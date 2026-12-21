import express from "express";
import { v2 as cloud } from "cloudinary";
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";
import multer from "multer";
import { z } from "zod";
import { protect } from "./auth.js";
import { ObjectId } from "mongodb";
import {
  db,
  localImages,
  origin,
  id,
  env,
  check,
  records,
  errors,
} from "./db.js";
export const integrations = express();
export async function storePreviewImage(bytes: Buffer) {
  check(localImages, "Local uploads disabled", 403);
  const row = await db.collection("previewImages").insertOne({ bytes });
  return origin + "/api/demo-images/" + row.insertedId;
}
if (localImages)
  integrations.get("/api/demo-images/:id", async (req, res) => {
    const row = await db
      .collection("previewImages")
      .findOne({ _id: new ObjectId(id.parse(req.params.id)) });
    check(row, "Image not found", 404);
    res.type("image/webp").send(Buffer.from(row.bytes.buffer));
  });
integrations.post(
  "/api/upload",
  protect,
  multer({ limits: { fileSize: 5000000, files: 1 } }).single("image"),
  async (req, res) => {
    const f = req.file;
    check(
      f &&
        ["image/jpeg", "image/webp", "image/png"].includes(f.mimetype) &&
        (await fileTypeFromBuffer(f.buffer))?.mime === f.mimetype,
      "Invalid image",
    );
    const clean = await sharp(f.buffer, { limitInputPixels: 24000000 })
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .webp()
      .toBuffer()
      .catch(() => {
        throw Object.assign(Error("Invalid or oversized image"), {
          status: 400,
        });
      });
    if (localImages && !process.env.CLOUDINARY_API_SECRET)
      return res.json({ url: await storePreviewImage(clean) });
    cloud.config({
      cloud_name: env("CLOUDINARY_CLOUD_NAME"),
      api_key: env("CLOUDINARY_API_KEY"),
      api_secret: env("CLOUDINARY_API_SECRET"),
    });
    const upload = await cloud.uploader.upload(
      "data:image/webp;base64," + clean.toString("base64"),
      { folder: "loopkind/" + res.locals.user.id },
    );
    res.json({ url: upload.secure_url });
  },
);
