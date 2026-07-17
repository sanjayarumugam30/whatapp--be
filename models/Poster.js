const mongoose = require('mongoose');

const posterSchema = mongoose.Schema({
  title: {
    type: String,
    required: true
  },
  description: {
    type: String
  },
  instagramLink: {
    type: String
  },
  youtubeLink: {
    type: String
  },
  fileUrl: {
    type: String // URL or path to the uploaded file (PDF/Image)
  },
  fileType: {
    type: String // e.g. 'image' or 'pdf'
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

const Poster = mongoose.model('Poster', posterSchema, 'reports');

module.exports = Poster;
