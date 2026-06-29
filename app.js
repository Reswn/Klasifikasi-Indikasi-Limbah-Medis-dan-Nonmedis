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

const PORT = Number(process.env.PORT) || 5100;

/*
|--------------------------------------------------------------------------
| Konfigurasi EJS
|--------------------------------------------------------------------------
*/

app.set("view engine", "ejs");

app.set(
  "views",
  path.join(__dirname, "views")
);

/*
|--------------------------------------------------------------------------
| Middleware
|--------------------------------------------------------------------------
*/

app.use(express.json());

app.use(
  express.urlencoded({
    extended: true,
  })
);

app.use(
  express.static(
    path.join(__dirname, "public")
  )
);

/*
|--------------------------------------------------------------------------
| Route halaman web
|--------------------------------------------------------------------------
*/

app.use(modelTestRoutes);

/*
|--------------------------------------------------------------------------
| Route API
|--------------------------------------------------------------------------
|
| predictionRoutes mendefinisikan route /predict.
| Prefix /api menghasilkan endpoint:
|
| POST /api/predict
|
*/

app.use(
  "/api",
  predictionRoutes
);

/*
|--------------------------------------------------------------------------
| Penanganan halaman atau endpoint tidak ditemukan
|--------------------------------------------------------------------------
*/

app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({
      success: false,
      message: "Endpoint API tidak ditemukan.",
    });
  }

  return res.status(404).send(
    "Halaman tidak ditemukan."
  );
});

/*
|--------------------------------------------------------------------------
| Penanganan kesalahan aplikasi
|--------------------------------------------------------------------------
*/

app.use((error, req, res, next) => {
  console.error(
    "Kesalahan aplikasi:",
    error
  );

  if (res.headersSent) {
    return next(error);
  }

  if (req.path.startsWith("/api/")) {
    return res.status(500).json({
      success: false,
      message:
        "Terjadi kesalahan internal pada aplikasi.",
    });
  }

  return res.status(500).send(
    "Terjadi kesalahan internal pada aplikasi."
  );
});

/*
|--------------------------------------------------------------------------
| Menjalankan server
|--------------------------------------------------------------------------
*/

app.listen(PORT, () => {
  console.log(
    "========================================"
  );

  console.log(
    "WEB KLASIFIKASI BERHASIL DIJALANKAN"
  );

  console.log(
    `Halaman: http://localhost:${PORT}/model-test`
  );

  console.log(
    `Endpoint: POST http://localhost:${PORT}/api/predict`
  );

  console.log(
    "========================================"
  );
});
