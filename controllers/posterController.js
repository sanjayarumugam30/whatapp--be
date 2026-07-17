const Poster = require('../models/Poster');
const path = require('path');
const fs = require('fs');

const getPosters = async (req, res) => {
  try {
    const query = req.user.role === 'admin' ? {} : { createdBy: req.user._id };
    const posters = await Poster.find(query).populate('createdBy', 'username');
    res.json(posters);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createPoster = async (req, res) => {
  const { title, description, instagramLink, youtubeLink } = req.body;
  let fileUrl = '';
  let fileType = '';

  if (req.file) {
    fileUrl = `/uploads/${req.file.filename}`;
    fileType = req.file.mimetype.startsWith('image') ? 'image' : 'pdf';
  }

  try {
    const poster = await Poster.create({
      title,
      description,
      instagramLink,
      youtubeLink,
      fileUrl,
      fileType,
      createdBy: req.user._id
    });
    res.status(201).json(poster);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updatePoster = async (req, res) => {
  const { title, description, instagramLink, youtubeLink } = req.body;
  
  try {
    const poster = await Poster.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!poster) return res.status(404).json({ message: 'Poster not found' });

    poster.title = title || poster.title;
    if (description !== undefined) poster.description = description;
    if (instagramLink !== undefined) poster.instagramLink = instagramLink;
    if (youtubeLink !== undefined) poster.youtubeLink = youtubeLink;

    if (req.file) {
      if (poster.fileUrl) {
        const filePath = path.join(__dirname, '..', poster.fileUrl);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
      poster.fileUrl = `/uploads/${req.file.filename}`;
      poster.fileType = req.file.mimetype.startsWith('image') ? 'image' : 'pdf';
    }

    const updatedPoster = await poster.save();
    res.json(updatedPoster);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deletePoster = async (req, res) => {
  try {
    const poster = await Poster.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (poster) {
      if (poster.fileUrl) {
        const filePath = path.join(__dirname, '..', poster.fileUrl);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
      await Poster.deleteOne({ _id: poster._id });
      res.json({ message: 'Poster removed' });
    } else {
      res.status(404).json({ message: 'Poster not found' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { getPosters, createPoster, updatePoster, deletePoster };
