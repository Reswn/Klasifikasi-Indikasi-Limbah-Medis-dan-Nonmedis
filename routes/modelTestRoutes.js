"use strict";

const express = require("express");

const router = express.Router();

/*
|--------------------------------------------------------------------------
| Redirect halaman utama
|--------------------------------------------------------------------------
|
| Ketika pengguna membuka http://localhost:5100,
| arahkan ke halaman pengujian model.
|
*/

router.get("/", (req, res) => {
  return res.redirect("/model-test");
});

/*
|--------------------------------------------------------------------------
| Halaman pengujian model
|--------------------------------------------------------------------------
*/

router.get("/model-test", (req, res, next) => {
  try {
    return res.render("modelTest", {
      pageTitle: "Pengujian Model Klasifikasi Limbah",
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;