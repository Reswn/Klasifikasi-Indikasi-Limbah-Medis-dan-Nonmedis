
"use strict";

const axios = require("axios");
const FormData = require("form-data");

const DEFAULT_INFERENCE_SERVICE_URL =
  "http://127.0.0.1:8000";

const DEFAULT_PREDICTION_TIMEOUT_MS =
  15000;

const DEFAULT_HEALTH_TIMEOUT_MS =
  5000;

function normalizeBaseUrl(url) {
  return String(url || "")
    .trim()
    .replace(/\/+$/, "");
}

function getInferenceBaseUrl() {
  return normalizeBaseUrl(
    process.env.INFERENCE_SERVICE_URL
      || DEFAULT_INFERENCE_SERVICE_URL
  );
}

function getPredictionTimeout() {
  const timeout = Number(
    process.env.INFERENCE_TIMEOUT_MS
  );

  return Number.isFinite(timeout)
    && timeout > 0
    ? timeout
    : DEFAULT_PREDICTION_TIMEOUT_MS;
}

function createServiceError(
  message,
  statusCode,
  cause = null
) {
  const error = new Error(message);

  error.statusCode = statusCode;

  if (cause) {
    error.cause = cause;
  }

  return error;
}

function resolveAxiosError(
  error,
  fallbackMessage
) {
  if (error.code === "ECONNABORTED") {
    return createServiceError(
      "Waktu permintaan ke layanan inferensi habis.",
      504,
      error
    );
  }

  if (
    error.code === "ECONNREFUSED"
    || error.code === "ENOTFOUND"
    || error.code === "ECONNRESET"
  ) {
    return createServiceError(
      "Layanan inferensi tidak dapat dihubungi.",
      503,
      error
    );
  }

  if (error.response) {
    const statusCode =
      Number(error.response.status) || 502;

    const responseMessage =
      error.response.data?.message
      || error.response.data?.detail
      || fallbackMessage;

    return createServiceError(
      responseMessage,
      statusCode,
      error
    );
  }

  return createServiceError(
    fallbackMessage,
    502,
    error
  );
}

async function predictImage(file) {
  if (
    !file
    || !Buffer.isBuffer(file.buffer)
  ) {
    throw createServiceError(
      "Berkas citra tidak tersedia.",
      400
    );
  }

  const baseUrl =
    getInferenceBaseUrl();

  const formData =
    new FormData();

  formData.append(
    "image",
    file.buffer,
    {
      filename:
        file.originalname
        || "image.jpg",

      contentType:
        file.mimetype
        || "image/jpeg",

      knownLength:
        file.size
        || file.buffer.length,
    }
  );

  try {
    const response =
      await axios.post(
        `${baseUrl}/predict`,
        formData,
        {
          headers: {
            ...formData.getHeaders(),
          },

          maxBodyLength: Infinity,
          maxContentLength: Infinity,

          timeout:
            getPredictionTimeout(),

          validateStatus: () => true,
        }
      );

    if (
      response.status < 200
      || response.status >= 300
    ) {
      const message =
        response.data?.message
        || response.data?.detail
        || (
          "Layanan inferensi gagal "
          + "memproses citra."
        );

      throw createServiceError(
        message,
        response.status || 502
      );
    }

    if (
      !response.data
      || response.data.success !== true
      || !response.data.prediction
    ) {
      throw createServiceError(
        "Respons layanan inferensi tidak valid.",
        502
      );
    }

    return response.data;
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }

    throw resolveAxiosError(
      error,
      "Terjadi kesalahan saat menghubungi layanan inferensi."
    );
  }
}

async function checkInferenceHealth() {
  const baseUrl =
    getInferenceBaseUrl();

  try {
    const response =
      await axios.get(
        `${baseUrl}/health`,
        {
          timeout:
            DEFAULT_HEALTH_TIMEOUT_MS,

          headers: {
            Accept: "application/json",
          },

          validateStatus: () => true,
        }
      );

    if (
      response.status < 200
      || response.status >= 300
    ) {
      throw createServiceError(
        "Layanan inferensi memberikan respons yang tidak berhasil.",
        503
      );
    }

    if (
      !response.data
      || response.data.success !== true
      || response.data.status !== "ready"
    ) {
      throw createServiceError(
        "Model inferensi belum siap digunakan.",
        503
      );
    }

    return {
      success: true,
      status: "ready",

      service_url:
        baseUrl,

      model_name:
        response.data.model_name
        || null,

      model_format:
        response.data.model_format
        || null,

      input_shape:
        response.data.input_shape
        || null,

      output_shape:
        response.data.output_shape
        || null,

      preprocess_mode:
        response.data.preprocess_mode
        || null,

      class_index_mapping:
        response.data.class_index_mapping
        || null,
    };
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }

    throw resolveAxiosError(
      error,
      "Layanan inferensi tidak dapat diperiksa."
    );
  }
}

module.exports = {
  predictImage,
  checkInferenceHealth,
};

