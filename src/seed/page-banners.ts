/**
 * Updates the inner-page banner images (About, Products, Sustainability,
 * Certifications, Journal, Contact) to cool-toned photos.
 *
 * For each page it uploads the photo to Cloudinary (fixed public id, so
 * re-running overwrites instead of duplicating) and then updates that page's
 * active page_banner record, or creates one if the page has none.
 * Other banner fields (title, order, active, ...) are left unchanged.
 *
 * The previous image URL is printed for every page so a change can be undone
 * in Admin → Banners.
 *
 * Photos: Pexels (free for commercial use, no attribution required).
 *
 * Run: npm run seed:page-banners
 */
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { AppModule } from '../app.module';
import { Banner, BannerKind } from '../modules/banners/schemas/banner.schema';
import { CloudinaryProvider } from '../modules/uploads/cloudinary.provider';

const logger = new Logger('PageBanners');

const pexels = (id: number) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1920&h=1080&fit=crop`;

const PAGE_BANNERS: { pageKey: string; source: string; note: string }[] = [
  { pageKey: 'about', source: pexels(8246486), note: 'Spinning mill in an Indian textile factory' },
  { pageKey: 'products', source: pexels(11438346), note: 'Bedroom with grey and white bed linen' },
  { pageKey: 'sustainability', source: pexels(13924870), note: 'Cotton field under a blue sky' },
  { pageKey: 'certifications', source: pexels(32931971), note: 'Close-up of blue and white woven fabric' },
  { pageKey: 'journal', source: pexels(6850493), note: 'Rolled blue and white fabric' },
  { pageKey: 'contact', source: pexels(4794851), note: 'Striped linen kitchen towels' },
];

async function run() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  const bannerModel = app.get<Model<any>>(getModelToken(Banner.name));
  const cloudinary = app.get(CloudinaryProvider);

  if (!cloudinary.isConfigured) {
    throw new Error('Cloudinary is not configured (CLOUDINARY_* env vars).');
  }

  for (const { pageKey, source, note } of PAGE_BANNERS) {
    const uploaded = await cloudinary.client.uploader.upload(source, {
      folder: cloudinary.folder,
      public_id: `page-banner-${pageKey}`,
      overwrite: true,
      resource_type: 'image',
    });
    const image = uploaded.secure_url;

    const existing = await bannerModel
      .findOne({ kind: BannerKind.PAGE_BANNER, pageKey, active: true })
      .sort({ order: 1, createdAt: -1 });

    if (existing) {
      const previous = existing.image;
      existing.image = image;
      await existing.save();
      logger.log(`${pageKey}: updated (${note})\n    old: ${previous}\n    new: ${image}`);
    } else {
      await bannerModel.create({
        kind: BannerKind.PAGE_BANNER,
        pageKey,
        title: `${pageKey} page banner`,
        description: `${pageKey} page banner image`,
        image,
        ctaLabel: 'View',
        ctaHref: `/${pageKey}`,
        order: 0,
        active: true,
      });
      logger.log(`${pageKey}: created (${note})\n    new: ${image}`);
    }
  }

  logger.log('✅  Page banners updated.');
  await app.close();
  process.exit(0);
}

run().catch((err) => {
  logger.error('Page banner update failed', err);
  process.exit(1);
});
