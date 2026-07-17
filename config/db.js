const mongoose = require('mongoose');
const dns = require('dns');

// Force Node to use Google DNS to bypass local ISP blocks on MongoDB
dns.setServers(['8.8.8.8', '8.8.4.4']);

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);

    // Drop the old global unique index on whatsappNumber if it exists
    try {
      const clientsCollection = mongoose.connection.collection('clients');
      const indexes = await clientsCollection.indexes();
      const hasOldIndex = indexes.some(idx => idx.name === 'whatsappNumber_1');
      if (hasOldIndex) {
        await clientsCollection.dropIndex('whatsappNumber_1');
        console.log('Successfully dropped old global unique index: whatsappNumber_1');
      }
    } catch (indexError) {
      console.warn('Could not drop old whatsappNumber_1 index:', indexError.message);
    }

    // Migrate company to leadBy for clients
    try {
      const clientsCollection = mongoose.connection.collection('clients');
      const cursor = clientsCollection.find({ company: { $exists: true }, leadBy: { $exists: false } });
      const clientsToMigrate = await cursor.toArray();
      if (clientsToMigrate.length > 0) {
        console.log(`Migrating ${clientsToMigrate.length} clients: setting 'leadBy' from 'company'`);
        for (const doc of clientsToMigrate) {
          await clientsCollection.updateOne(
            { _id: doc._id },
            { 
              $set: { leadBy: doc.company },
              $unset: { company: "" }
            }
          );
        }
        console.log('Migration complete.');
      }
    } catch (migrationError) {
      console.warn('Could not migrate company to leadBy:', migrationError.message);
    }

    // Clean up/Delete seeded contacts from the database
    try {
      const usersCollection = mongoose.connection.collection('users');
      const clientsCollection = mongoose.connection.collection('clients');
      
      let allUsers = await usersCollection.find({}).toArray();
      if (allUsers.length === 0) {
        console.log('No users found in database! Seeding default admin user...');
        const bcrypt = require('bcryptjs');
        const hashedPassword = await bcrypt.hash('password123', 10);
        const adminUser = {
          username: 'admin',
          email: 'admin@admin.com',
          password: hashedPassword,
          role: 'admin',
          createdAt: new Date(),
          updatedAt: new Date()
        };
        const result = await usersCollection.insertOne(adminUser);
        allUsers = [adminUser];
        console.log('Default admin user successfully created: admin@admin.com / password123');
      }

      const seedNumbers = [
        '919787890996',
        '917540020267',
        '919095748812',
        '919688556585',
        '919047011593',
        '919095039100',
        '916369963733'
      ];

      const deleteResult = await clientsCollection.deleteMany({
        whatsappNumber: { $in: seedNumbers }
      });
      if (deleteResult.deletedCount > 0) {
        console.log(`Successfully deleted ${deleteResult.deletedCount} seeded contacts from the database.`);
      }
    } catch (cleanupError) {
      console.warn('Could not clean up seeded contacts:', cleanupError.message);
    }
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
