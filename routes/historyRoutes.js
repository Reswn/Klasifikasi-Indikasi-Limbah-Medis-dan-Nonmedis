"use strict";

const express =
  require("express");

const {
  historyAccessMiddleware,
  getHistoryListController,
  getHistoryDetailController,
  historyHealthController,
} = require(
  "../controllers/historyController"
);

const router =
  express.Router();


/*
|--------------------------------------------------------------------------
| PERLINDUNGAN AKSES RIWAYAT
|--------------------------------------------------------------------------
|
| Semua endpoint di dalam file ini membutuhkan HISTORY_ACCESS_KEY.
|
| Kunci dapat dikirim melalui:
|
| Header:
| x-history-access-key
|
| atau query parameter:
| ?key=KUNCI_AKSES
|
|--------------------------------------------------------------------------
*/

router.use(
  historyAccessMiddleware
);


/*
|--------------------------------------------------------------------------
| GET /api/history-health
|--------------------------------------------------------------------------
|
| Memeriksa koneksi Express dengan tabel prediction_history di Supabase.
|
|--------------------------------------------------------------------------
*/

router.get(
  "/history-health",
  historyHealthController
);


/*
|--------------------------------------------------------------------------
| GET /api/history
|--------------------------------------------------------------------------
|
| Membaca daftar riwayat prediksi.
|
| Query yang didukung:
|
| limit  : jumlah data, maksimal 200
| status : success atau failed
| source : upload, camera, atau esp32cam_gallery
|
|--------------------------------------------------------------------------
*/

router.get(
  "/history",
  getHistoryListController
);


/*
|--------------------------------------------------------------------------
| GET /api/history/:id
|--------------------------------------------------------------------------
|
| Membaca satu detail riwayat berdasarkan UUID.
|
|--------------------------------------------------------------------------
*/

router.get(
  "/history/:id",
  getHistoryDetailController
);


module.exports =
  router;