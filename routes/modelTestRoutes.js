"use strict";

const express =
  require("express");

const router =
  express.Router();


/*
|--------------------------------------------------------------------------
| HALAMAN UTAMA
|--------------------------------------------------------------------------
*/

router.get(
  "/",
  (req, res) => {
    return res.redirect(
      "/model-test"
    );
  }
);


/*
|--------------------------------------------------------------------------
| HALAMAN PENGUJIAN MODEL
|--------------------------------------------------------------------------
*/

router.get(
  "/model-test",
  (req, res) => {
    try {
      return res.render(
        "modelTest",
        {
          pageTitle:
            "Pengujian Model Klasifikasi Limbah",
        }
      );
    } catch (error) {
      console.error(
        "[MODEL TEST PAGE ERROR]",
        {
          message:
            error?.message
            || (
              "Halaman pengujian "
              + "gagal ditampilkan."
            ),
        }
      );

      return res
        .status(500)
        .send(
          "Halaman pengujian model "
          + "tidak dapat ditampilkan."
        );
    }
  }
);


/*
|--------------------------------------------------------------------------
| HALAMAN RIWAYAT PENGGUNAAN
|--------------------------------------------------------------------------
*/

router.get(
  "/history",
  (req, res) => {
    try {
      return res.render(
        "history",
        {
          pageTitle:
            "Riwayat Penggunaan Web Klasifikasi",
        }
      );
    } catch (error) {
      console.error(
        "[HISTORY PAGE ERROR]",
        {
          message:
            error?.message
            || (
              "Halaman riwayat "
              + "gagal ditampilkan."
            ),
        }
      );

      return res
        .status(500)
        .send(
          "Halaman riwayat penggunaan "
          + "tidak dapat ditampilkan."
        );
    }
  }
);


module.exports =
  router;