const mongoose = require('mongoose');

const ProjectSchema = new mongoose.Schema({
  projectId: {
    type: String,
    unique: true,
    index: true
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  category: {
    type: String,
    required: true
  },
  categoryName: {
    type: String,
    required: true
  },
  client: {
    type: String,
    trim: true,
    default: 'عميل EDGE'
  },
  year: {
    type: String,
    default: () => new Date().getFullYear().toString()
  },
  image: {
    type: String,
    required: true
  },
  gallery: {
    type: [String],
    default: []
  },
  description: {
    type: String,
    default: ''
  },
  tags: {
    type: [String],
    default: []
  },
  features: {
    type: [String],
    default: []
  },
  showInHome: {
    type: Boolean,
    default: true
  },
  isCustom: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

module.exports = mongoose.model('Project', ProjectSchema);

