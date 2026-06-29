"use strict";

const path = require("path");
const express = require("express");

require("dotenv").config();

const modelTestRoutes = require(
  "./routes/modelTestRoutes"
);

const predictionRoutes = require(
  "./routes/predictionRoutes"
);

const app = express();

const PORT =
  Number(process.env.PORT)
  || 5100;


/*
|--------------------------------------------------------------------------
| KONFIGURASI EJS
|--------------------------------------------------------------------------
*/

app.set(
  "view engine",
  "ejs"
);

app.set(
  "views",
  path.join(
    __dirname,
    "views"
  )
);


/*
|--------------------------------------------------------------------------
| MIDDLEWARE
|--------------------------------------------------------------------------
*/

app.use(
  express.json()
);

app.use(
  express.urlencoded({
    extended: true,
  })
);

app.use(
  express.static(
    path.join(
      __dirname,
      "public"
    )
  )
);


/*
|--------------------------------------------------------------------------
| ROUTE HALAMAN WEB
|--------------------------------------------------------------------------
*/

app.use(
  modelTestRoutes
);


/*
|--------------------------------------------------------------------------
| ROUTE API
|--------------------------------------------------------------------------
|
| Endpoint yang tersedia:
|
| GET  /api/health
| GET  /api/esp32cam-images
| POST /api/predict
|
|--------------------------------------------------------------------------
*/

app.use(
  "/api",
  predictionRoutes
);


/*
|--------------------------------------------------------------------------
| PENANGANAN ENDPOINT TIDAK DITEMUKAN
|--------------------------------------------------------------------------
*/

app.use(
  (req, res) => {
    if (
      req.path.startsWith(
        "/api/"
      )
    ) {
      return res
        .status(404)
        .json({
          success: false,
          message:
            "Endpoint API tidak ditemukan.",
          path:
            req.originalUrl,
        });
    }

    return res
      .status(404)
      .send(
        "Halaman tidak ditemukan."
      );
  }
);


/*
|--------------------------------------------------------------------------
| PENANGANAN KESALAHAN APLIKASI
|--------------------------------------------------------------------------
*/

app.use(
  (
    error,
    req,
    res,
    next
  ) => {
    console.error(
      "Kesalahan aplikasi:",
      error
    );

    if (
      res.headersSent
    ) {
      return next(
        error
      );
    }

    if (
      req.path.startsWith(
        "/api/"
      )
    ) {
      return res
        .status(500)
        .json({
          success: false,
          message:
            "Terjadi kesalahan internal "
            + "pada aplikasi.",
        });
    }

    return res
      .status(500)
      .send(
        "Terjadi kesalahan internal "
        + "pada aplikasi."
      );
  }
);


/*
|--------------------------------------------------------------------------
| MENJALANKAN SERVER LOKAL
|--------------------------------------------------------------------------
|
| Blok ini hanya berjalan saat:
|
| npm start
| node app.js
|
| Saat berada di Vercel, aplikasi akan diimpor sebagai Function
| sehingga app.listen tidak dijalankan.
|
|--------------------------------------------------------------------------
*/

if (
  require.main === module
) {
  app.listen(
    PORT,
    () => {
      const inferenceUrl =
        process.env
          .INFERENCE_SERVICE_URL
        || "http://127.0.0.1:8000";

      console.log(
        "========================================"
      );

      console.log(
        "WEB KLASIFIKASI BERHASIL DIJALANKAN"
      );

      console.log(
        `Halaman      : http://localhost:${PORT}/model-test`
      );

      console.log(
        `Health API   : http://localhost:${PORT}/api/health`
      );

      console.log(
        `Prediksi API : http://localhost:${PORT}/api/predict`
      );

      console.log(
        `Galeri API   : http://localhost:${PORT}/api/esp32cam-images`
      );

      console.log(
        `FastAPI      : ${inferenceUrl}`
      );

      console.log(
        "========================================"
      );
    }
  );
}


/*
|--------------------------------------------------------------------------
| EXPORT UNTUK VERCEL
|--------------------------------------------------------------------------
*/

module.exports = app;
