"use strict";

const path =
  require("path");

const express =
  require("express");

require("dotenv").config();


const modelTestRoutes =
  require(
    "./routes/modelTestRoutes"
  );

const predictionRoutes =
  require(
    "./routes/predictionRoutes"
  );

const historyRoutes =
  require(
    "./routes/historyRoutes"
  );


const app =
  express();

const PORT =
  Number(
    process.env.PORT
  )
  || 5100;


/*
|--------------------------------------------------------------------------
| KONFIGURASI APLIKASI
|--------------------------------------------------------------------------
*/

app.disable(
  "x-powered-by"
);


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
  express.json({
    limit:
      "1mb",
  })
);

app.use(
  express.urlencoded({
    extended:
      true,

    limit:
      "1mb",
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
|
| GET /
| GET /model-test
|
|--------------------------------------------------------------------------
*/

app.use(
  modelTestRoutes
);


/*
|--------------------------------------------------------------------------
| ROUTE API PREDIKSI
|--------------------------------------------------------------------------
|
| Endpoint:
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
| ROUTE API RIWAYAT
|--------------------------------------------------------------------------
|
| Endpoint:
|
| GET /api/history-health
| GET /api/history
| GET /api/history/:id
|
| Seluruh endpoint riwayat dilindungi HISTORY_ACCESS_KEY.
|
|--------------------------------------------------------------------------
*/

app.use(
  "/api",
  historyRoutes
);


/*
|--------------------------------------------------------------------------
| PENANGANAN ENDPOINT TIDAK DITEMUKAN
|--------------------------------------------------------------------------
*/

app.use(
  (
    req,
    res
  ) => {
    if (
      req.path.startsWith(
        "/api/"
      )
    ) {
      return res
        .status(404)
        .json({
          success:
            false,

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
      "[APPLICATION ERROR]",
      {
        message:
          error?.message
          || (
            "Terjadi kesalahan "
            + "yang tidak diketahui."
          ),

        statusCode:
          error?.statusCode
          || 500,

        path:
          req.originalUrl,

        method:
          req.method,

        cause:
          error?.cause?.message
          || null,
      }
    );

    if (
      res.headersSent
    ) {
      return next(
        error
      );
    }

    const statusCode =
      Number.isInteger(
        Number(
          error?.statusCode
        )
      )
      ? Number(
          error.statusCode
        )
      : 500;

    if (
      req.path.startsWith(
        "/api/"
      )
    ) {
      return res
        .status(
          statusCode
        )
        .json({
          success:
            false,

          message:
            statusCode === 500
              ? (
                  "Terjadi kesalahan internal "
                  + "pada aplikasi."
                )
              : (
                  error?.message
                  || (
                    "Permintaan tidak "
                    + "dapat diproses."
                  )
                ),
        });
    }

    return res
      .status(
        statusCode
      )
      .send(
        statusCode === 500
          ? (
              "Terjadi kesalahan internal "
              + "pada aplikasi."
            )
          : (
              error?.message
              || (
                "Permintaan tidak "
                + "dapat diproses."
              )
            )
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
| Pada Vercel, aplikasi diekspor sebagai serverless function sehingga
| app.listen tidak dijalankan.
|
|--------------------------------------------------------------------------
*/

if (
  require.main
  === module
) {
  app.listen(
    PORT,
    () => {
      const baseUrl =
        `http://localhost:${PORT}`;

      const inferenceUrl =
        String(
          process.env
            .INFERENCE_SERVICE_URL
          || "http://127.0.0.1:8000"
        )
          .trim()
          .replace(
            /\/+$/,
            ""
          );

      const supabaseConfigured =
        Boolean(
          String(
            process.env.SUPABASE_URL
            || ""
          ).trim()
          && String(
            process.env
              .SUPABASE_SECRET_KEY
            || ""
          ).trim()
        );

      const historyAccessConfigured =
        Boolean(
          String(
            process.env
              .HISTORY_ACCESS_KEY
            || ""
          ).trim()
        );

      console.log(
        "========================================"
      );

      console.log(
        "WEB KLASIFIKASI BERHASIL DIJALANKAN"
      );

      console.log(
        "========================================"
      );

      console.log(
        `Halaman       : ${baseUrl}/model-test`
      );

      console.log(
        `Health API    : ${baseUrl}/api/health`
      );

      console.log(
        `Prediksi API  : ${baseUrl}/api/predict`
      );

      console.log(
        `Galeri API    : ${baseUrl}/api/esp32cam-images`
      );

      console.log(
        `Riwayat API   : ${baseUrl}/api/history`
      );

      console.log(
        `History Health: ${baseUrl}/api/history-health`
      );

      console.log(
        "----------------------------------------"
      );

      console.log(
        `FastAPI       : ${inferenceUrl}`
      );

      console.log(
        `Supabase      : ${
          supabaseConfigured
            ? "Terkonfigurasi"
            : "Belum dikonfigurasi"
        }`
      );

      console.log(
        `Akses Riwayat : ${
          historyAccessConfigured
            ? "Terkonfigurasi"
            : "Belum dikonfigurasi"
        }`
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

module.exports =
  app;