/**
 * Portfolio Projects Router (/api/projects & /api/uploads/cloudinary-signature)
 * Optimized for huge image/file catalogs:
 * - Never returns raw base64 blobs in JSON list responses
 * - Serves legacy MongoDB base64 images as cacheable binary via /:id/media/:index
 * - Supports category filtering, homeOnly, search, pagination, and category counts
 */

const express = require('express');
const mongoose = require('mongoose');
const crypto = require('crypto');

const Project = require('../models/Project');
const {
  VALID_PROJECT_CATEGORIES,
  isDataImage,
  parseDataImage,
  validImageReference,
  normalizeProjectGallery,
  serializeProject,
  getRawProjectMediaList
} = require('../utils/media');

function createProjectsRouter({ requireAdmin, requireDatabase, rateLimit, cleanText, escapeRegex, isDatabaseConnected }) {
  const router = express.Router();

  // Cloudinary upload signature (admin only)
  router.post('/uploads/cloudinary-signature', requireAdmin, rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 60,
    message: 'تجاوزت الحد المسموح لرفع الصور. حاول لاحقاً.'
  }), (req, res) => {
    const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = process.env;
    if (!cloudName || !apiKey || !apiSecret) {
      return res.status(503).json({
        success: false,
        message: 'رفع الصور السحابي غير مهيأ. أضف إعدادات Cloudinary إلى متغيرات البيئة.'
      });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'edge-studio/projects';
    const signature = crypto
      .createHash('sha1')
      .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
      .digest('hex');
    res.json({ success: true, cloudName, apiKey, timestamp, folder, signature });
  });

  // Serve project media binary (fast + immutable browser/CDN cache)
  router.get('/projects/:id/media/:index', async (req, res) => {
    try {
      if (!isDatabaseConnected()) {
        return res.status(503).end();
      }
      const mediaIndex = /^\d+$/.test(req.params.index) ? Number(req.params.index) : -1;
      if (mediaIndex < 0 || mediaIndex > 20) return res.status(404).end();

      const { id } = req.params;
      const project = await Project.findOne(
        { $or: [{ projectId: id }, ...(mongoose.isValidObjectId(id) ? [{ _id: id }] : [])] },
        { image: 1, gallery: 1, updatedAt: 1 }
      ).lean();

      if (!project) return res.status(404).end();
      const mediaList = getRawProjectMediaList(project);
      const source = mediaList[mediaIndex];
      if (!source) return res.status(404).end();

      if (isDataImage(source)) {
        const parsed = parseDataImage(source);
        if (!parsed) return res.status(404).end();
        const etag = `"${crypto.createHash('md5').update(parsed.buffer).digest('hex')}"`;
        if (req.headers['if-none-match'] === etag) {
          return res.status(304).end();
        }
        res.set({
          'Content-Type': parsed.mimeType,
          'Content-Length': String(parsed.buffer.length),
          'Cache-Control': 'public, max-age=31536000, immutable',
          'ETag': etag,
          'X-Content-Type-Options': 'nosniff'
        });
        return res.send(parsed.buffer);
      }

      if (/^https:\/\/[^\s]+$/i.test(source) || /^\/?assets\//.test(source)) {
        return res.redirect(302, source);
      }

      return res.status(404).end();
    } catch (err) {
      return res.status(500).end();
    }
  });

  // List projects (lightweight JSON, optional filtering & pagination)
  router.get('/projects', async (req, res) => {
    try {
      if (!isDatabaseConnected()) {
        return res.json({ success: true, projects: [], total: 0, hasMore: false, counts: {} });
      }

      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const homeOnly = req.query.homeOnly === 'true' || req.query.homeOnly === '1';
      const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 80) : '';
      const hasPagination = req.query.limit !== undefined || req.query.page !== undefined;
      const limit = hasPagination ? Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 100) : 0;
      const page = hasPagination ? Math.max(parseInt(req.query.page, 10) || 1, 1) : 1;

      const filter = {};
      if (category && category !== 'all' && VALID_PROJECT_CATEGORIES.includes(category)) {
        filter.category = category;
      }
      if (homeOnly) {
        filter.showInHome = { $ne: false };
      }
      if (search) {
        const regex = new RegExp(escapeRegex(search), 'i');
        filter.$or = [{ title: regex }, { client: regex }, { tags: regex }, { categoryName: regex }];
      }

      const includeCounts = req.query.counts !== 'false';
      const listQuery = Project.find(filter)
        .select('projectId title category categoryName client year image gallery description tags features showInHome createdAt')
        .sort({ createdAt: -1 })
        .lean();

      if (hasPagination) {
        listQuery.skip((page - 1) * limit).limit(limit);
      }

      const [rawProjects, total, countBuckets] = await Promise.all([
        listQuery,
        Project.countDocuments(filter),
        includeCounts
          ? Project.aggregate([
              {
                $group: {
                  _id: '$category',
                  count: { $sum: 1 },
                  homeCount: { $sum: { $cond: [{ $ne: ['$showInHome', false] }, 1, 0] } }
                }
              }
            ])
          : Promise.resolve(null)
      ]);

      const projects = rawProjects.map(serializeProject);

      let counts;
      if (countBuckets) {
        counts = { all: 0, home: 0 };
        for (const cat of VALID_PROJECT_CATEGORIES) counts[cat] = 0;
        for (const bucket of countBuckets) {
          counts.all += bucket.count;
          counts.home += bucket.homeCount;
          if (bucket._id) counts[bucket._id] = bucket.count;
        }
      }

      res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.json({
        success: true,
        projects,
        total,
        page,
        limit: hasPagination ? limit : total,
        hasMore: hasPagination ? page * limit < total : false,
        ...(counts ? { counts } : {})
      });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // Get single project by ID
  router.get('/projects/:id', async (req, res) => {
    try {
      if (!isDatabaseConnected()) {
        return res.status(503).json({ success: false, message: 'قاعدة البيانات غير متاحة حالياً.' });
      }
      const { id } = req.params;
      const project = await Project.findOne({
        $or: [{ projectId: id }, ...(mongoose.isValidObjectId(id) ? [{ _id: id }] : [])]
      }).lean();
      if (!project) return res.status(404).json({ success: false, message: 'المشروع غير موجود.' });
      res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.json({ success: true, project: serializeProject(project) });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // Create project (admin only)
  router.post('/projects', requireAdmin, requireDatabase, async (req, res) => {
    try {
      const data = req.body || {};
      const gallery = normalizeProjectGallery(data.gallery, data.image);
      const primaryImage = gallery[0];
      if (!cleanText(data.title, 160) || !primaryImage) {
        return res.status(400).json({ success: false, message: 'اسم المشروع ورابط صورة صالح مطلوبان.' });
      }
      if (data.showInHome !== undefined && typeof data.showInHome !== 'boolean') {
        return res.status(400).json({ success: false, message: 'قيمة عرض المشروع غير صالحة.' });
      }

      const newProj = new Project({
        projectId: `proj-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        title: cleanText(data.title, 160),
        category: VALID_PROJECT_CATEGORIES.includes(data.category) ? data.category : 'social',
        categoryName: cleanText(data.categoryName, 100) || 'تصميم إبداعي',
        client: cleanText(data.client, 120) || 'عميل EDGE',
        year: cleanText(data.year, 4) || new Date().getFullYear().toString(),
        image: primaryImage,
        gallery,
        description: cleanText(data.description, 2000),
        tags: Array.isArray(data.tags) ? data.tags.slice(0, 20).map(tag => cleanText(tag, 50)).filter(Boolean) : [],
        features: Array.isArray(data.features) ? data.features.slice(0, 20).map(feature => cleanText(feature, 200)).filter(Boolean) : [],
        showInHome: data.showInHome !== false,
        isCustom: true
      });

      await newProj.save();
      res.status(201).json({
        success: true,
        message: 'تم حفظ المشروع في قاعدة البيانات بنجاح.',
        project: serializeProject(newProj.toObject())
      });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // Update project (admin only)
  router.put('/projects/:id', requireAdmin, requireDatabase, async (req, res) => {
    try {
      const { id } = req.params;
      const input = req.body || {};
      const allowedFields = ['title', 'category', 'categoryName', 'client', 'year', 'image', 'gallery', 'description', 'tags', 'features', 'showInHome'];
      const data = {};
      for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(input, field)) data[field] = input[field];
      }

      if (data.title !== undefined) data.title = cleanText(data.title, 160);
      if (data.category !== undefined && !VALID_PROJECT_CATEGORIES.includes(data.category)) {
        return res.status(400).json({ success: false, message: 'تصنيف المشروع غير صالح.' });
      }
      if (data.categoryName !== undefined) data.categoryName = cleanText(data.categoryName, 100);
      if (data.client !== undefined) data.client = cleanText(data.client, 120);
      if (data.year !== undefined) data.year = cleanText(data.year, 4);
      if (data.description !== undefined) data.description = cleanText(data.description, 2000);
      for (const field of ['tags', 'features']) {
        if (data[field] !== undefined) {
          if (!Array.isArray(data[field])) return res.status(400).json({ success: false, message: 'قائمة بيانات المشروع غير صالحة.' });
          data[field] = data[field].slice(0, 20).map(value => cleanText(value, field === 'tags' ? 50 : 200)).filter(Boolean);
        }
      }
      if (data.showInHome !== undefined && typeof data.showInHome !== 'boolean') {
        return res.status(400).json({ success: false, message: 'قيمة عرض المشروع غير صالحة.' });
      }

      // Preserve legacy base64 entries when admin reorders/removes gallery items
      const needsMediaResolve =
        (data.image && data.image.startsWith('/api/projects/')) ||
        (Array.isArray(data.gallery) && data.gallery.some(u => typeof u === 'string' && u.startsWith('/api/projects/')));

      let existingRawMedia = [];
      if (needsMediaResolve) {
        const existingDoc = await Project.findOne(
          { $or: [{ projectId: id }, ...(mongoose.isValidObjectId(id) ? [{ _id: id }] : [])] },
          { image: 1, gallery: 1 }
        ).lean();
        if (existingDoc) existingRawMedia = getRawProjectMediaList(existingDoc);
      }

      const resolveMediaRef = (ref) => {
        const match = typeof ref === 'string' ? ref.match(/\/api\/projects\/[^/]+\/media\/(\d+)$/) : null;
        if (match) {
          const idx = Number(match[1]);
          return existingRawMedia[idx] || null;
        }
        return validImageReference(ref) ? ref : null;
      };

      if (data.image !== undefined) {
        const resolved = resolveMediaRef(data.image);
        if (!resolved) {
          return res.status(400).json({ success: false, message: 'يجب استخدام رابط صورة HTTPS أو صورة من مجلد assets.' });
        }
        data.image = resolved;
      }

      if (data.gallery !== undefined) {
        if (!Array.isArray(data.gallery)) {
          return res.status(400).json({ success: false, message: 'قائمة صور المشروع غير صالحة.' });
        }
        const resolvedList = [];
        const seen = new Set();
        for (const item of data.gallery.slice(0, 20)) {
          const resolved = resolveMediaRef(item);
          if (resolved && !seen.has(resolved)) {
            seen.add(resolved);
            resolvedList.push(resolved);
          }
        }
        if (resolvedList.length === 0) {
          return res.status(400).json({ success: false, message: 'يجب أن يحتوي المشروع على صورة صالحة واحدة على الأقل.' });
        }
        data.gallery = resolvedList;
        if (!data.image) data.image = resolvedList[0];
      }

      const updated = await Project.findOneAndUpdate(
        { $or: [{ projectId: id }, ...(mongoose.isValidObjectId(id) ? [{ _id: id }] : [])] },
        { $set: data },
        { new: true, runValidators: true }
      ).lean();

      if (!updated) return res.status(404).json({ success: false, message: 'المشروع غير موجود.' });
      res.json({ success: true, message: 'تم تحديث المشروع بنجاح.', project: serializeProject(updated) });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // Delete project (admin only)
  router.delete('/projects/:id', requireAdmin, requireDatabase, async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await Project.findOneAndDelete({
        $or: [{ projectId: id }, ...(mongoose.isValidObjectId(id) ? [{ _id: id }] : [])]
      });
      if (!deleted) return res.status(404).json({ success: false, message: 'المشروع غير موجود.' });
      res.json({ success: true, message: 'تم حذف المشروع بنجاح.' });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  return router;
}

module.exports = { createProjectsRouter };
