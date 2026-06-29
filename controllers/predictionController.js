"use strict";

const {
  predictImage,
  checkInferenceHealth,
} = require("../services/inferenceService");


function getValidStatusCode(
  error,
  fallbackStatusCode = 500
) {
  const statusCode = Number(
    error?.statusCode
  );

  if (
    Number.isInteger(statusCode)
    && statusCode >= 400
    && statusCode <= 599
  ) {
    return statusCode;
  }

  return fallbackStatusCode;
}


function getErrorMessage(
  error,
  fallbackMessage
) {
  const message =
    error?.message;

  if (
    typeof message === "string"
    && message.trim()
  ) {
    return message.trim();
  }

  return fallbackMessage;
}


/*
|--------------------------------------------------------------------------
| POST /api/predict
|--------------------------------------------------------------------------
*/

async function predictImageController(
  req,
  res
) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message:
          "Citra belum dipilih. "
          + "Kirim citra menggunakan field image.",
      });
    }

    const inferenceResult =
      await predictImage(
        req.file
      );

    if (
      !inferenceResult
      || inferenceResult.success !== true
      || !inferenceResult.prediction
    ) {
      return res.status(502).json({
        success: false,
        message:
          "Respons layanan inferensi "
          + "tidak memiliki format yang valid.",
      });
    }

    return res.status(200).json({
      success: true,
      prediction:
        inferenceResult.prediction,
    });
  } catch (error) {
    const statusCode =
      getValidStatusCode(
        error,
        500
      );

    const message =
      getErrorMessage(
        error,
        "Terjadi kesalahan saat melakukan prediksi."
      );

    console.error(
      "[PREDICTION ERROR]",
      {
        statusCode,
        message,
        cause:
          error?.cause?.message
          || null,
      }
    );

    return res.status(
      statusCode
    ).json({
      success: false,
      message,
    });
  }
}


/*
|--------------------------------------------------------------------------
| GET /api/health
|--------------------------------------------------------------------------
*/

async function inferenceHealthController(
  req,
  res
) {
  try {
    if (
      typeof checkInferenceHealth
      !== "function"
    ) {
      return res.status(500).json({
        success: false,
        status: "unavailable",
        message:
          "Fungsi pemeriksaan layanan inferensi belum tersedia.",
      });
    }

    const healthResult =
      await checkInferenceHealth();

    if (
      !healthResult
      || healthResult.success !== true
      || healthResult.status !== "ready"
    ) {
      return res.status(503).json({
        success: false,
        status: "unavailable",
        message:
          "Layanan inferensi belum siap digunakan.",
      });
    }

    return res.status(200).json({
      success: true,
      status: "ready",
      message:
        "Layanan inferensi dan model siap digunakan.",

      model_name:
        healthResult.model_name
        || null,

      model_format:
        healthResult.model_format
        || null,

      input_shape:
        healthResult.input_shape
        || null,

      output_shape:
        healthResult.output_shape
        || null,

      preprocess_mode:
        healthResult.preprocess_mode
        || null,

      class_index_mapping:
        healthResult.class_index_mapping
        || null,
    });
  } catch (error) {
    const statusCode =
      getValidStatusCode(
        error,
        503
      );

    const message =
      getErrorMessage(
        error,
        "Layanan inferensi tidak dapat dihubungi."
      );

    console.error(
      "[HEALTH CHECK ERROR]",
      {
        statusCode,
        message,
        cause:
          error?.cause?.message
          || null,
      }
    );

    return res.status(
      statusCode
    ).json({
      success: false,
      status: "unavailable",
      message,
    });
  }
}


module.exports = {
  predictImageController,
  inferenceHealthController,
};