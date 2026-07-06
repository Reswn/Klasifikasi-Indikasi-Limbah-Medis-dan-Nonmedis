"use strict";

const {
  predictImage,
  checkInferenceHealth,
} = require("../services/inferenceService");

const {
  savePredictionHistory,
} = require("../services/historyService");


function getValidStatusCode(
  error,
  fallbackStatusCode = 500
) {
  const statusCode =
    Number(error?.statusCode);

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


function getRequestSource(req) {
  return (
    req.body?.source
    || req.headers["x-image-source"]
    || "upload"
  );
}


function getRequestUserAgent(req) {
  return (
    req.get("user-agent")
    || null
  );
}


function createControllerError(
  message,
  statusCode = 500
) {
  const error =
    new Error(message);

  error.statusCode =
    statusCode;

  return error;
}


/*
|--------------------------------------------------------------------------
| PENYIMPANAN RIWAYAT
|--------------------------------------------------------------------------
|
| Kegagalan penyimpanan riwayat tidak boleh menggagalkan prediksi.
|
|--------------------------------------------------------------------------
*/

async function saveHistorySafely(
  historyData
) {
  try {
    const savedHistory =
      await savePredictionHistory(
        historyData
      );

    console.log(
      "[HISTORY SAVED]",
      {
        id:
          savedHistory?.id
          || null,

        status:
          savedHistory?.status
          || null,

        source:
          savedHistory?.source
          || null,
      }
    );

    return savedHistory;
  } catch (error) {
    console.error(
      "[HISTORY SAVE ERROR]",
      {
        message:
          error?.message
          || "Riwayat gagal disimpan.",

        cause:
          error?.cause?.message
          || null,
      }
    );

    return null;
  }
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
  const requestSource =
    getRequestSource(req);

  const userAgent =
    getRequestUserAgent(req);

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
      throw createControllerError(
        "Respons layanan inferensi "
        + "tidak memiliki format yang valid.",
        502
      );
    }

    const savedHistory =
      await saveHistorySafely({
        source:
          requestSource,

        fileName:
          req.file.originalname,

        mimeType:
          req.file.mimetype,

        fileSizeBytes:
          req.file.size
          || req.file.buffer?.length
          || null,

        prediction:
          inferenceResult.prediction,

        status:
          "success",

        imageUrl:
          req.body?.image_url
          || null,

        userAgent,
      });

    return res.status(200).json({
      success: true,

      prediction:
        inferenceResult.prediction,

      history_id:
        savedHistory?.id
        || null,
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

    if (req.file) {
      await saveHistorySafely({
        source:
          requestSource,

        fileName:
          req.file.originalname,

        mimeType:
          req.file.mimetype,

        fileSizeBytes:
          req.file.size
          || req.file.buffer?.length
          || null,

        status:
          "failed",

        errorMessage:
          message,

        imageUrl:
          req.body?.image_url
          || null,

        userAgent,
      });
    }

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
          "Fungsi pemeriksaan layanan "
          + "inferensi belum tersedia.",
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
          "Layanan inferensi belum "
          + "siap digunakan.",
      });
    }

    return res.status(200).json({
      success: true,
      status: "ready",

      message:
        "Layanan inferensi dan model "
        + "siap digunakan.",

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