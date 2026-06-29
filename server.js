const express = require("express");

const router = express.Router();

router.get("/", (req, res) => {
  return res.redirect("/model-test");
});

router.get("/model-test", (req, res) => {
  try {
    return res.render("modelTest", {
      pageTitle: "Pengujian Model Klasifikasi Limbah",
    });
  } catch (error) {
    console.error(
      "Gagal menampilkan halaman pengujian model:",
      error
    );

    return res.status(500).send(
      "Halaman pengujian model tidak dapat ditampilkan."
    );
  }
});

module.exports = router;