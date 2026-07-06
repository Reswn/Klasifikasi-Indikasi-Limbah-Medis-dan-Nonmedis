"use strict";

const crypto = require("crypto");

const {
  getPredictionHistory,
  getPredictionHistoryById,
  checkHistoryService,
} = require("../services/historyService");


/*
|--------------------------------------------------------------------------
| UTILITAS ERROR
|--------------------------------------------------------------------------
*/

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


/*
|--------------------------------------------------------------------------
| AKSES RIWAYAT
|--------------------------------------------------------------------------
*/

function getConfiguredAccessKey() {
  return String(
    process.env.HISTORY_ACCESS_KEY
    || ""
  ).trim();
}


function getRequestAccessKey(req) {
  return String(
    req.get("x-history-access-key")
    || req.query?.key
    || ""
  ).trim();
}


function compareAccessKeys(
  configuredKey,
  suppliedKey
) {
  if (
    !configuredKey
    || !suppliedKey
  ) {
    return false;
  }

  const configuredBuffer =
    Buffer.from(
      configuredKey,
      "utf8"
    );

  const suppliedBuffer =
    Buffer.from(
      suppliedKey,
      "utf8"
    );

  if (
    configuredBuffer.length
    !== suppliedBuffer.length
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    configuredBuffer,
    suppliedBuffer
  );
}


function historyAccessMiddleware(
  req,
  res,
  next
) {
  const configuredKey =
    getConfiguredAccessKey();

  if (!configuredKey) {
    return res.status(503).json({
      success: false,
      message:
        "HISTORY_ACCESS_KEY belum dikonfigurasi.",
    });
  }

  const suppliedKey =
    getRequestAccessKey(req);

  if (
    !compareAccessKeys(
      configuredKey,
      suppliedKey
    )
  ) {
    return res.status(401).json({
      success: false,
      message:
        "Akses riwayat tidak diizinkan.",
    });
  }

  return next();
}


/*
|--------------------------------------------------------------------------
| NORMALISASI PARAMETER
|--------------------------------------------------------------------------
*/

function normalizeLimit(
  value
) {
  const numericValue =
    Number(value);

  if (
    !Number.isInteger(numericValue)
    || numericValue <= 0
  ) {
    return 50;
  }

  return Math.min(
    numericValue,
    200
  );
}


function normalizeStatus(
  value
) {
  const normalizedValue =
    String(value || "")
      .trim()
      .toLowerCase();

  if (
    normalizedValue === "success"
    || normalizedValue === "failed"
  ) {
    return normalizedValue;
  }

  return null;
}


function normalizeSource(
  value
) {
  const normalizedValue =
    String(value || "")
      .trim()
      .toLowerCase();

  const allowedSources =
    new Set([
      "upload",
      "camera",
      "esp32cam_gallery",
    ]);

  return allowedSources.has(
    normalizedValue
  )
    ? normalizedValue
    : null;
}


/*
|--------------------------------------------------------------------------
| MEMBENTUK RINGKASAN
|--------------------------------------------------------------------------
*/

function buildHistorySummary(
  historyItems
) {
  const summary = {
    total:
      historyItems.length,

    success:
      0,

    failed:
      0,

    medical:
      0,

    non_medical:
      0,

    upload:
      0,

    camera:
      0,

    esp32cam_gallery:
      0,
  };

  historyItems.forEach(
    (item) => {
      if (
        item.status === "success"
      ) {
        summary.success +=
          1;
      }

      if (
        item.status === "failed"
      ) {
        summary.failed +=
          1;
      }

      if (
        item.predicted_class
        === "medis"
      ) {
        summary.medical +=
          1;
      }

      if (
        item.predicted_class
        === "non_medis"
      ) {
        summary.non_medical +=
          1;
      }

      if (
        item.source
        === "upload"
      ) {
        summary.upload +=
          1;
      }

      if (
        item.source
        === "camera"
      ) {
        summary.camera +=
          1;
      }

      if (
        item.source
        === "esp32cam_gallery"
      ) {
        summary.esp32cam_gallery +=
          1;
      }
    }
  );

  return summary;
}


/*
|--------------------------------------------------------------------------
| MENYARING DATA UNTUK RESPONS
|--------------------------------------------------------------------------
*/

function sanitizeHistoryItem(
  item
) {
  return {
    id:
      item.id,

    created_at:
      item.created_at,

    source:
      item.source,

    file_name:
      item.file_name,

    mime_type:
      item.mime_type,

    file_size_bytes:
      item.file_size_bytes,

    predicted_class:
      item.predicted_class,

    class_label:
      item.class_label,

    confidence_percent:
      item.confidence_percent,

    probability_medis:
      item.probability_medis,

    probability_non_medis:
      item.probability_non_medis,

    inference_time_ms:
      item.inference_time_ms,

    model_name:
      item.model_name,

    model_format:
      item.model_format,

    status:
      item.status,

    error_message:
      item.error_message,

    image_url:
      item.image_url,
  };
}


/*
|--------------------------------------------------------------------------
| GET /api/history
|--------------------------------------------------------------------------
*/

async function getHistoryListController(
  req,
  res
) {
  try {
    const limit =
      normalizeLimit(
        req.query?.limit
      );

    const status =
      normalizeStatus(
        req.query?.status
      );

    const source =
      normalizeSource(
        req.query?.source
      );

    const historyItems =
      await getPredictionHistory({
        limit,
        status,
        source,
      });

    const sanitizedItems =
      historyItems.map(
        sanitizeHistoryItem
      );

    return res.status(200).json({
      success: true,

      total:
        sanitizedItems.length,

      filters: {
        limit,
        status,
        source,
      },

      summary:
        buildHistorySummary(
          sanitizedItems
        ),

      history:
        sanitizedItems,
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
        "Riwayat prediksi gagal dibaca."
      );

    console.error(
      "[HISTORY LIST ERROR]",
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
| GET /api/history/:id
|--------------------------------------------------------------------------
*/

async function getHistoryDetailController(
  req,
  res
) {
  try {
    const historyId =
      String(
        req.params?.id
        || ""
      ).trim();

    if (!historyId) {
      return res.status(400).json({
        success: false,
        message:
          "ID riwayat tidak tersedia.",
      });
    }

    const historyItem =
      await getPredictionHistoryById(
        historyId
      );

    return res.status(200).json({
      success: true,

      history:
        sanitizeHistoryItem(
          historyItem
        ),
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
        "Detail riwayat gagal dibaca."
      );

    console.error(
      "[HISTORY DETAIL ERROR]",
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
| GET /api/history-health
|--------------------------------------------------------------------------
*/

async function historyHealthController(
  req,
  res
) {
  try {
    const healthResult =
      await checkHistoryService();

    return res.status(200).json({
      success: true,
      status: "ready",

      message:
        "Layanan penyimpanan riwayat siap digunakan.",

      table:
        healthResult.table
        || "prediction_history",

      total_records:
        healthResult.total_records
        ?? null,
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
        "Layanan riwayat tidak dapat dihubungi."
      );

    console.error(
      "[HISTORY HEALTH ERROR]",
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
  historyAccessMiddleware,
  getHistoryListController,
  getHistoryDetailController,
  historyHealthController,
};