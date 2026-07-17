const posterController = require('./posterController');
module.exports = {
  getReports: posterController.getPosters,
  createReport: posterController.createPoster,
  updateReport: posterController.updatePoster,
  deleteReport: posterController.deletePoster
};
