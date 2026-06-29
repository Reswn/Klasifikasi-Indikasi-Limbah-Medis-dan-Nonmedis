"use strict";

const fs = require("fs/promises");
const path = require("path");
const express = require("express");
const multer = require("multer");

const {
  predictImageController,
  inferenceHealthController,
} = require("../controllers/predictionController");

const router = express.Router();

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
]);

const ALLOWED_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
]);

const ESP32CAM_DIRECTORY = path.join(
  __dirname,
  "..",
  "public",
  "img",
  "esp32cam"
);


/*
|--------------------------------------------------------------------------
| KONFIGURASI MULTER
|--------------------------------------------------------------------------
*/

const storage = multer.memoryStorage();

const upload = multer({
  storage,

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },

  fileFilter: (
    req,
    file,
    callback
  ) => {
    const mimeType = String(
      file.mimetype || ""
    ).toLowerCase();

    const extension = path
      .extname(
        file.originalname || ""
      )
      .toLowerCase();

    const validMimeType =
      ALLOWED_MIME_TYPES.has(
        mimeType
      );

    const validExtension =
      ALLOWED_EXTENSIONS.has(
        extension
      );

    if (
      !validMimeType
      || !validExtension
    ) {
      const error = new Error(
        "Format berkas tidak didukung. "
        + "Gunakan JPEG, JPG, atau PNG."
      );

      error.statusCode = 400;

      return callback(error);
    }

    return callback(
      null,
      true
    );
  },
});


/*
|--------------------------------------------------------------------------
| MIDDLEWARE UPLOAD CITRA
|--------------------------------------------------------------------------
*/

function uploadSingleImage(
  req,
  res,
  next
) {
  upload.single("image")(
    req,
    res,
    (error) => {
      if (!error) {
        return next();
      }

      if (
        error instanceof multer.MulterError
      ) {
        if (
          error.code
          === "LIMIT_FILE_SIZE"
        ) {
          return res.status(413).json({
            success: false,

            message:
              "Ukuran citra melebihi "
              + "batas maksimal 5 MB.",
          });
        }

        if (
          error.code
          === "LIMIT_FILE_COUNT"
        ) {
          return res.status(400).json({
            success: false,

            message:
              "Hanya satu citra yang "
              + "dapat diuji.",
          });
        }

        if (
          error.code
          === "LIMIT_UNEXPECTED_FILE"
        ) {
          return res.status(400).json({
            success: false,

            message:
              "Gunakan field bernama image "
              + "untuk mengirim citra.",
          });
        }

        return res.status(400).json({
          success: false,

          message:
            "Berkas citra tidak dapat diproses.",
        });
      }

      if (error.statusCode) {
        return res
          .status(error.statusCode)
          .json({
            success: false,
            message: error.message,
          });
      }

      return next(error);
    }
  );
}


/*
|--------------------------------------------------------------------------
| GET /api/health
|--------------------------------------------------------------------------
| Memeriksa koneksi Node.js ke FastAPI dan kesiapan model TFLite.
|--------------------------------------------------------------------------
*/

router.get(
  "/health",
  inferenceHealthController
);


/*
|--------------------------------------------------------------------------
| GET /api/esp32cam-images
|--------------------------------------------------------------------------
| Membaca daftar citra dari folder:
| public/img/esp32cam
|--------------------------------------------------------------------------
*/

router.get(
  "/esp32cam-images",
  async (
    req,
    res,
    next
  ) => {
    try {
      await fs.mkdir(
        ESP32CAM_DIRECTORY,
        {
          recursive: true,
        }
      );

      const directoryEntries =
        await fs.readdir(
          ESP32CAM_DIRECTORY,
          {
            withFileTypes: true,
          }
        );

      const images =
        directoryEntries
          .filter((entry) => {
            if (!entry.isFile()) {
              return false;
            }

            const extension = path
              .extname(entry.name)
              .toLowerCase();

            return ALLOWED_EXTENSIONS.has(
              extension
            );
          })
          .sort(
            (
              firstEntry,
              secondEntry
            ) => {
              return firstEntry.name.localeCompare(
                secondEntry.name,
                "id",
                {
                  numeric: true,
                  sensitivity: "base",
                }
              );
            }
          )
          .map((entry) => {
            return {
              name: entry.name,

              url:
                "/img/esp32cam/"
                + encodeURIComponent(
                  entry.name
                ),
            };
          });

      res.setHeader(
        "Cache-Control",
        "no-store"
      );

      return res.status(200).json({
        success: true,
        total: images.length,
        images,
      });
    } catch (error) {
      return next(error);
    }
  }
);


/*
|--------------------------------------------------------------------------
| POST /api/predict
|--------------------------------------------------------------------------
| Menerima citra dari frontend dan meneruskannya ke FastAPI.
|--------------------------------------------------------------------------
*/

router.post(
  "/predict",
  uploadSingleImage,
  predictImageController
);


module.exports = router;

