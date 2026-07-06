"use strict";

const {
  createClient,
} = require("@supabase/supabase-js");


const HISTORY_TABLE =
  "prediction_history";

const DEFAULT_HISTORY_LIMIT =
  50;

const MAX_HISTORY_LIMIT =
  200;


let supabaseClient = null;


/*
|--------------------------------------------------------------------------
| PEMBENTUK ERROR
|--------------------------------------------------------------------------
*/

function createHistoryError(
  message,
  statusCode = 500,
  cause = null
) {
  const error =
    new Error(message);

  error.statusCode =
    statusCode;

  if (cause) {
    error.cause =
      cause;
  }

  return error;
}


/*
|--------------------------------------------------------------------------
| KONFIGURASI SUPABASE
|--------------------------------------------------------------------------
*/

function getSupabaseConfiguration() {
  const supabaseUrl =
    String(
      process.env.SUPABASE_URL
      || ""
    ).trim();

  const supabaseSecretKey =
    String(
      process.env.SUPABASE_SECRET_KEY
      || ""
    ).trim();

  if (!supabaseUrl) {
    throw createHistoryError(
      "SUPABASE_URL belum dikonfigurasi.",
      500
    );
  }

  if (!supabaseSecretKey) {
    throw createHistoryError(
      "SUPABASE_SECRET_KEY belum dikonfigurasi.",
      500
    );
  }

  return {
    supabaseUrl,
    supabaseSecretKey,
  };
}


function getSupabaseClient() {
  if (supabaseClient) {
    return supabaseClient;
  }

  const {
    supabaseUrl,
    supabaseSecretKey,
  } = getSupabaseConfiguration();

  supabaseClient =
    createClient(
      supabaseUrl,
      supabaseSecretKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }
    );

  return supabaseClient;
}


/*
|--------------------------------------------------------------------------
| NORMALISASI DATA
|--------------------------------------------------------------------------
*/

function normalizeText(
  value,
  fallback = null
) {
  if (
    value === undefined
    || value === null
  ) {
    return fallback;
  }

  const normalizedValue =
    String(value).trim();

  return normalizedValue
    || fallback;
}


function normalizeNumber(
  value,
  fallback = null
) {
  if (
    value === undefined
    || value === null
    || value === ""
  ) {
    return fallback;
  }

  const numericValue =
    Number(value);

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}


function normalizeInteger(
  value,
  fallback = null
) {
  const numericValue =
    normalizeNumber(
      value,
      fallback
    );

  if (
    numericValue === null
    || numericValue === undefined
  ) {
    return fallback;
  }

  return Math.max(
    0,
    Math.round(
      numericValue
    )
  );
}


/*
|--------------------------------------------------------------------------
| NORMALISASI SUMBER CITRA
|--------------------------------------------------------------------------
|
| Nilai yang disimpan ke database:
|
| upload
| camera
| esp32cam_gallery
|
|--------------------------------------------------------------------------
*/

function normalizeSource(source) {
  const normalizedSource =
    String(source || "")
      .trim()
      .toLowerCase();

  const sourceMapping = {
    manual:
      "upload",

    upload:
      "upload",

    uploaded:
      "upload",

    file:
      "upload",

    local:
      "upload",

    camera:
      "camera",

    kamera:
      "camera",

    capture:
      "camera",

    gallery:
      "esp32cam_gallery",

    galeri:
      "esp32cam_gallery",

    esp32cam:
      "esp32cam_gallery",

    esp32_cam:
      "esp32cam_gallery",

    esp32cam_gallery:
      "esp32cam_gallery",

    "esp32cam-gallery":
      "esp32cam_gallery",
  };

  return (
    sourceMapping[normalizedSource]
    || "upload"
  );
}


function normalizeStatus(status) {
  const normalizedStatus =
    String(status || "")
      .trim()
      .toLowerCase();

  if (
    normalizedStatus === "failed"
    || normalizedStatus === "failure"
    || normalizedStatus === "error"
  ) {
    return "failed";
  }

  return "success";
}


function normalizeHistoryLimit(limit) {
  const numericLimit =
    Number(limit);

  if (
    !Number.isInteger(numericLimit)
    || numericLimit <= 0
  ) {
    return DEFAULT_HISTORY_LIMIT;
  }

  return Math.min(
    numericLimit,
    MAX_HISTORY_LIMIT
  );
}


/*
|--------------------------------------------------------------------------
| MEMBENTUK DATA RIWAYAT
|--------------------------------------------------------------------------
*/

function buildHistoryRecord(data = {}) {
  const prediction =
    data.prediction
    && typeof data.prediction === "object"
      ? data.prediction
      : {};

  const classProbabilities =
    prediction.class_probabilities
    && typeof prediction.class_probabilities
      === "object"
      ? prediction.class_probabilities
      : {};

  const status =
    normalizeStatus(
      data.status
    );

  return {
    source:
      normalizeSource(
        data.source
      ),

    file_name:
      normalizeText(
        data.fileName
        ?? data.file_name
      ),

    mime_type:
      normalizeText(
        data.mimeType
        ?? data.mime_type
      ),

    file_size_bytes:
      normalizeInteger(
        data.fileSizeBytes
        ?? data.file_size_bytes
      ),

    predicted_class:
      normalizeText(
        prediction.class_name
        ?? data.predictedClass
        ?? data.predicted_class
      ),

    class_label:
      normalizeText(
        prediction.class_label
        ?? data.classLabel
        ?? data.class_label
      ),

    confidence_percent:
      normalizeNumber(
        prediction.confidence_percent
        ?? data.confidencePercent
        ?? data.confidence_percent
      ),

    probability_medis:
      normalizeNumber(
        classProbabilities.medis
        ?? data.probabilityMedis
        ?? data.probability_medis
      ),

    probability_non_medis:
      normalizeNumber(
        classProbabilities.non_medis
        ?? data.probabilityNonMedis
        ?? data.probability_non_medis
      ),

    inference_time_ms:
      normalizeNumber(
        prediction.inference_time_ms
        ?? data.inferenceTimeMs
        ?? data.inference_time_ms
      ),

    model_name:
      normalizeText(
        prediction.model_name
        ?? data.modelName
        ?? data.model_name
      ),

    model_format:
      normalizeText(
        prediction.model_format
        ?? data.modelFormat
        ?? data.model_format
      ),

    status,

    error_message:
      status === "failed"
        ? normalizeText(
            data.errorMessage
            ?? data.error_message,
            "Proses prediksi gagal."
          )
        : null,

    /*
    |--------------------------------------------------------------------------
    | PENYIMPANAN GAMBAR OPSIONAL
    |--------------------------------------------------------------------------
    |
    | image_url akan bernilai null apabila gambar tidak disimpan.
    | Nantinya dapat diisi URL Supabase Storage atau Cloudinary.
    |
    |--------------------------------------------------------------------------
    */

    image_url:
      normalizeText(
        data.imageUrl
        ?? data.image_url
      ),

    user_agent:
      normalizeText(
        data.userAgent
        ?? data.user_agent
      ),
  };
}


/*
|--------------------------------------------------------------------------
| MENYIMPAN RIWAYAT
|--------------------------------------------------------------------------
*/

async function savePredictionHistory(
  historyData
) {
  const client =
    getSupabaseClient();

  const record =
    buildHistoryRecord(
      historyData
    );

  const {
    data,
    error,
  } = await client
    .from(HISTORY_TABLE)
    .insert(record)
    .select()
    .single();

  if (error) {
    throw createHistoryError(
      "Riwayat prediksi gagal disimpan.",
      500,
      error
    );
  }

  return data;
}


/*
|--------------------------------------------------------------------------
| MEMBACA DAFTAR RIWAYAT
|--------------------------------------------------------------------------
*/

async function getPredictionHistory(
  options = {}
) {
  const client =
    getSupabaseClient();

  const limit =
    normalizeHistoryLimit(
      options.limit
    );

  let query =
    client
      .from(HISTORY_TABLE)
      .select("*")
      .order(
        "created_at",
        {
          ascending: false,
        }
      )
      .limit(limit);

  const normalizedStatus =
    normalizeText(
      options.status
    );

  if (
    normalizedStatus === "success"
    || normalizedStatus === "failed"
  ) {
    query =
      query.eq(
        "status",
        normalizedStatus
      );
  }

  const normalizedSource =
    normalizeText(
      options.source
    );

  if (normalizedSource) {
    query =
      query.eq(
        "source",
        normalizeSource(
          normalizedSource
        )
      );
  }

  const {
    data,
    error,
  } = await query;

  if (error) {
    throw createHistoryError(
      "Riwayat prediksi gagal dibaca.",
      500,
      error
    );
  }

  return Array.isArray(data)
    ? data
    : [];
}


/*
|--------------------------------------------------------------------------
| MEMBACA SATU RIWAYAT
|--------------------------------------------------------------------------
*/

async function getPredictionHistoryById(
  historyId
) {
  const normalizedId =
    normalizeText(
      historyId
    );

  if (!normalizedId) {
    throw createHistoryError(
      "ID riwayat tidak tersedia.",
      400
    );
  }

  const client =
    getSupabaseClient();

  const {
    data,
    error,
  } = await client
    .from(HISTORY_TABLE)
    .select("*")
    .eq(
      "id",
      normalizedId
    )
    .maybeSingle();

  if (error) {
    throw createHistoryError(
      "Riwayat prediksi gagal dibaca.",
      500,
      error
    );
  }

  if (!data) {
    throw createHistoryError(
      "Riwayat prediksi tidak ditemukan.",
      404
    );
  }

  return data;
}


/*
|--------------------------------------------------------------------------
| PEMERIKSAAN KONEKSI RIWAYAT
|--------------------------------------------------------------------------
*/

async function checkHistoryService() {
  const client =
    getSupabaseClient();

  const {
    count,
    error,
  } = await client
    .from(HISTORY_TABLE)
    .select(
      "id",
      {
        head: true,
        count: "exact",
      }
    );

  if (error) {
    throw createHistoryError(
      "Layanan penyimpanan riwayat tidak siap.",
      503,
      error
    );
  }

  return {
    success: true,
    status: "ready",
    table: HISTORY_TABLE,
    total_records:
      Number.isInteger(count)
        ? count
        : 0,
  };
}


/*
|--------------------------------------------------------------------------
| PEMERIKSAAN KONFIGURASI
|--------------------------------------------------------------------------
*/

function isHistoryServiceConfigured() {
  const supabaseUrl =
    String(
      process.env.SUPABASE_URL
      || ""
    ).trim();

  const supabaseSecretKey =
    String(
      process.env.SUPABASE_SECRET_KEY
      || ""
    ).trim();

  return Boolean(
    supabaseUrl
    && supabaseSecretKey
  );
}


/*
|--------------------------------------------------------------------------
| EXPORT
|--------------------------------------------------------------------------
*/

module.exports = {
  savePredictionHistory,
  getPredictionHistory,
  getPredictionHistoryById,
  checkHistoryService,
  isHistoryServiceConfigured,
};