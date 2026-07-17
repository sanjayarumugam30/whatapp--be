const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getPosters, createPoster, updatePoster, deletePoster } = require('../controllers/posterController');
const { protect } = require('../middlewares/authMiddleware');

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const uploadDir = path.join(__dirname, '..', 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir);
    }
    cb(null, 'uploads/');
  },
  filename(req, file, cb) {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});

const upload = multer({ storage });

router.route('/')
  .get(protect, getPosters)
  .post(protect, upload.single('file'), createPoster);

router.route('/:id')
  .put(protect, upload.single('file'), updatePoster)
  .delete(protect, deletePoster);

module.exports = router;
