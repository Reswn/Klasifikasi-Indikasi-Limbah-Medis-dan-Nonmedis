from __future__ import annotations

import io
import math
import os
import threading
import time
from pathlib import Path
from typing import Any

import numpy as np
import tensorflow as tf
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool


# ============================================================
# KONFIGURASI DASAR
# ============================================================

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

MODEL_PATH_VALUE = os.getenv(
    "MODEL_PATH",
    "models/MobileNetV2_float16.tflite",
).strip()

MODEL_PATH = Path(MODEL_PATH_VALUE)

if not MODEL_PATH.is_absolute():
    MODEL_PATH = BASE_DIR / MODEL_PATH

MODEL_PATH = MODEL_PATH.resolve()

MODEL_NAME = os.getenv(
    "MODEL_NAME",
    "MobileNetV2",
).strip()

MODEL_FORMAT_OVERRIDE = os.getenv(
    "MODEL_FORMAT",
    "",
).strip()

MODEL_INPUT_WIDTH = int(
    os.getenv("MODEL_INPUT_WIDTH", "224")
)

MODEL_INPUT_HEIGHT = int(
    os.getenv("MODEL_INPUT_HEIGHT", "224")
)

CLASSIFICATION_THRESHOLD = float(
    os.getenv("CLASSIFICATION_THRESHOLD", "0.5")
)

TFLITE_NUM_THREADS = max(
    1,
    int(os.getenv("TFLITE_NUM_THREADS", "2")),
)

DEBUG_MODEL_OUTPUT = os.getenv(
    "DEBUG_MODEL_OUTPUT",
    "false",
).strip().lower() in {
    "1",
    "true",
    "yes",
    "on",
}

HOST = os.getenv(
    "HOST",
    "127.0.0.1",
).strip()

PORT = int(
    os.getenv("PORT", "8000")
)

MAX_FILE_SIZE = 5 * 1024 * 1024

# ============================================================
# KONFIGURASI YANG HARUS SAMA DENGAN PELATIHAN
# ============================================================
#
# Berdasarkan notebook pelatihan:
#
# CLASS_TO_LABEL = {
#     "non_medis": 0,
#     "medis": 1,
# }
#
# Model menggunakan Dense(1, activation="sigmoid").
# Karena itu, output satu neuron adalah probabilitas kelas indeks 1,
# yaitu kelas "medis".
#
# Preprocessing MobileNetV2 juga sudah dimasukkan ke graph model:
#
# tf.keras.applications.mobilenet_v2.preprocess_input(inputs)
#
# Maka layanan inferensi harus memberikan citra RGB float32 dengan
# rentang asli 0 sampai 255. Jangan melakukan normalisasi tambahan.
# ============================================================

CLASS_NAMES = (
    "non_medis",
    "medis",
)

CLASS_LABELS = (
    "Nonmedis",
    "Medis",
)

PREPROCESS_MODE = "in_graph"

ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
}

ALLOWED_IMAGE_FORMATS = {
    "JPEG",
    "PNG",
}


# ============================================================
# VALIDASI KONFIGURASI
# ============================================================

def validate_configuration() -> None:
    if not MODEL_NAME:
        raise ValueError(
            "MODEL_NAME tidak boleh kosong."
        )

    if MODEL_INPUT_WIDTH <= 0 or MODEL_INPUT_HEIGHT <= 0:
        raise ValueError(
            "MODEL_INPUT_WIDTH dan MODEL_INPUT_HEIGHT "
            "harus lebih besar dari 0."
        )

    if not 0.0 < CLASSIFICATION_THRESHOLD < 1.0:
        raise ValueError(
            "CLASSIFICATION_THRESHOLD harus berada "
            "di antara 0 dan 1."
        )

    if PORT <= 0 or PORT > 65535:
        raise ValueError(
            "PORT harus berada pada rentang 1 sampai 65535."
        )


validate_configuration()


# ============================================================
# HELPER RESPONS ERROR
# ============================================================

def create_error_response(
    message: str,
    status_code: int,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "message": message,
        },
    )


# ============================================================
# CLASSIFIER TENSORFLOW LITE
# ============================================================

class TFLiteClassifier:
    def __init__(self, model_path: Path) -> None:
        if not model_path.is_file():
            raise FileNotFoundError(
                "Model TensorFlow Lite tidak ditemukan: "
                f"{model_path}"
            )

        self.model_path = model_path

        self.interpreter = tf.lite.Interpreter(
            model_path=str(model_path),
            num_threads=TFLITE_NUM_THREADS,
        )

        self.interpreter.allocate_tensors()

        self.input_details = (
            self.interpreter.get_input_details()
        )

        self.output_details = (
            self.interpreter.get_output_details()
        )

        if len(self.input_details) != 1:
            raise ValueError(
                "Model harus memiliki tepat satu tensor input."
            )

        if len(self.output_details) != 1:
            raise ValueError(
                "Model harus memiliki tepat satu tensor output."
            )

        self.input_detail = self.input_details[0]
        self.output_detail = self.output_details[0]

        # Interpreter TFLite tidak aman dipakai secara bersamaan
        # dari beberapa thread tanpa penguncian.
        self.lock = threading.Lock()

        self._validate_model_input()
        self._validate_model_output()

        self.model_format = self._resolve_model_format()

        self._display_model_information()

    def _validate_model_input(self) -> None:
        actual_shape = tuple(
            int(value)
            for value in self.input_detail["shape"]
        )

        expected_shape = (
            1,
            MODEL_INPUT_HEIGHT,
            MODEL_INPUT_WIDTH,
            3,
        )

        if actual_shape != expected_shape:
            raise ValueError(
                "Ukuran input model tidak sesuai. "
                f"Input model adalah {actual_shape}, "
                f"sedangkan konfigurasi adalah {expected_shape}. "
                "Sesuaikan MODEL_INPUT_WIDTH dan "
                "MODEL_INPUT_HEIGHT pada file .env."
            )

    def _validate_model_output(self) -> None:
        output_shape = tuple(
            int(value)
            for value in self.output_detail["shape"]
        )

        output_size = int(
            np.prod(output_shape)
        )

        if output_size not in {1, 2}:
            raise ValueError(
                "Output model tidak didukung. "
                "Model harus menghasilkan satu nilai sigmoid "
                "atau dua nilai softmax/logit. "
                f"Output saat ini adalah {output_shape}."
            )

    def _resolve_model_format(self) -> str:
        if MODEL_FORMAT_OVERRIDE:
            return MODEL_FORMAT_OVERRIDE

        filename = self.model_path.name.lower()
        input_dtype = self.input_detail["dtype"]
        output_dtype = self.output_detail["dtype"]

        if (
            "int8" in filename
            or np.issubdtype(input_dtype, np.integer)
            or np.issubdtype(output_dtype, np.integer)
        ):
            return "TensorFlow Lite INT8"

        if (
            "float16" in filename
            or "fp16" in filename
        ):
            return "TensorFlow Lite Float16"

        return "TensorFlow Lite Float32"

    def _display_model_information(self) -> None:
        print("=" * 68)
        print("MODEL TENSORFLOW LITE BERHASIL DIMUAT")
        print(f"Lokasi model       : {self.model_path}")
        print(f"Nama model         : {MODEL_NAME}")
        print(f"Format model       : {self.model_format}")
        print(
            "Input shape        :",
            self.input_detail["shape"].tolist(),
        )
        print(
            "Input dtype        :",
            self.input_detail["dtype"],
        )
        print(
            "Output shape       :",
            self.output_detail["shape"].tolist(),
        )
        print(
            "Output dtype       :",
            self.output_detail["dtype"],
        )
        print(f"Preprocessing      : {PREPROCESS_MODE}")
        print(f"Threshold          : {CLASSIFICATION_THRESHOLD}")
        print(f"Kelas indeks 0     : {CLASS_NAMES[0]}")
        print(f"Kelas indeks 1     : {CLASS_NAMES[1]}")
        print(
            "Arti output sigmoid: probabilitas kelas medis"
        )
        print("=" * 68)

    @staticmethod
    def _get_quantization_parameters(
        tensor_detail: dict[str, Any],
    ) -> tuple[float, int]:
        quantization_parameters = tensor_detail.get(
            "quantization_parameters",
            {},
        )

        scales = quantization_parameters.get(
            "scales",
            np.array([], dtype=np.float32),
        )

        zero_points = quantization_parameters.get(
            "zero_points",
            np.array([], dtype=np.int32),
        )

        if len(scales) == 1 and len(zero_points) == 1:
            return (
                float(scales[0]),
                int(zero_points[0]),
            )

        scale, zero_point = tensor_detail.get(
            "quantization",
            (0.0, 0),
        )

        return (
            float(scale),
            int(zero_point),
        )

    def _resize_like_training(
        self,
        image_array: np.ndarray,
    ) -> np.ndarray:
        """
        Menyamakan resize dengan pipeline pelatihan yang memakai
        tf.image.resize(image, (224, 224)).
        """

        resized_tensor = tf.image.resize(
            image_array,
            size=(
                MODEL_INPUT_HEIGHT,
                MODEL_INPUT_WIDTH,
            ),
            method="bilinear",
            preserve_aspect_ratio=False,
            antialias=False,
        )

        return resized_tensor.numpy().astype(
            np.float32,
            copy=False,
        )

    def _prepare_model_input(
        self,
        image: Image.Image,
    ) -> np.ndarray:
        corrected_image = ImageOps.exif_transpose(
            image
        )

        rgb_image = corrected_image.convert(
            "RGB"
        )

        image_array = np.asarray(
            rgb_image,
            dtype=np.float32,
        )

        resized_array = self._resize_like_training(
            image_array
        )

        # PENTING:
        # Nilai piksel tetap 0 sampai 255 karena preprocess_input
        # MobileNetV2 sudah menjadi bagian dari graph TFLite.
        batched_array = np.expand_dims(
            resized_array,
            axis=0,
        )

        return self._cast_or_quantize_input(
            batched_array
        )

    def _cast_or_quantize_input(
        self,
        input_array: np.ndarray,
    ) -> np.ndarray:
        input_dtype = self.input_detail["dtype"]

        if np.issubdtype(
            input_dtype,
            np.floating,
        ):
            return input_array.astype(
                input_dtype,
                copy=False,
            )

        if np.issubdtype(
            input_dtype,
            np.integer,
        ):
            scale, zero_point = (
                self._get_quantization_parameters(
                    self.input_detail
                )
            )

            if scale <= 0:
                raise ValueError(
                    "Parameter kuantisasi input tidak valid."
                )

            quantized_array = np.rint(
                (input_array / scale)
                + zero_point
            )

            dtype_limits = np.iinfo(
                input_dtype
            )

            quantized_array = np.clip(
                quantized_array,
                dtype_limits.min,
                dtype_limits.max,
            )

            return quantized_array.astype(
                input_dtype
            )

        raise TypeError(
            "Tipe input model tidak didukung: "
            f"{input_dtype}"
        )

    def _dequantize_output(
        self,
        output_tensor: np.ndarray,
    ) -> np.ndarray:
        output_dtype = self.output_detail["dtype"]

        if np.issubdtype(
            output_dtype,
            np.floating,
        ):
            return output_tensor.astype(
                np.float32,
                copy=False,
            )

        if np.issubdtype(
            output_dtype,
            np.integer,
        ):
            scale, zero_point = (
                self._get_quantization_parameters(
                    self.output_detail
                )
            )

            if scale <= 0:
                raise ValueError(
                    "Parameter kuantisasi output tidak valid."
                )

            return (
                output_tensor.astype(np.float32)
                - zero_point
            ) * scale

        raise TypeError(
            "Tipe output model tidak didukung: "
            f"{output_dtype}"
        )

    @staticmethod
    def _sigmoid(
        value: float,
    ) -> float:
        if value >= 0:
            return 1.0 / (
                1.0 + math.exp(-value)
            )

        exponential = math.exp(value)

        return exponential / (
            1.0 + exponential
        )

    @staticmethod
    def _softmax(
        values: np.ndarray,
    ) -> np.ndarray:
        shifted_values = (
            values - np.max(values)
        )

        exponential_values = np.exp(
            shifted_values
        )

        denominator = float(
            np.sum(exponential_values)
        )

        if (
            not math.isfinite(denominator)
            or denominator <= 0
        ):
            raise ValueError(
                "Output model tidak dapat "
                "diubah menjadi probabilitas."
            )

        return (
            exponential_values / denominator
        )

    def _extract_medical_probability(
        self,
        output_tensor: np.ndarray,
    ) -> float:
        """
        Menghasilkan probabilitas kelas medis.

        Pelatihan menetapkan:
        0 = non_medis
        1 = medis

        Untuk output sigmoid satu neuron, nilai output merupakan
        probabilitas kelas indeks 1, yaitu medis.
        """

        values = np.asarray(
            output_tensor,
            dtype=np.float32,
        ).reshape(-1)

        if not np.all(
            np.isfinite(values)
        ):
            raise ValueError(
                "Model menghasilkan nilai "
                "prediksi yang tidak valid."
            )

        if values.size == 1:
            medical_probability = float(
                values[0]
            )

            # Cadangan jika model ternyata menghasilkan logit.
            if not 0.0 <= medical_probability <= 1.0:
                medical_probability = self._sigmoid(
                    medical_probability
                )

            return float(
                np.clip(
                    medical_probability,
                    0.0,
                    1.0,
                )
            )

        if values.size == 2:
            values_are_probabilities = (
                np.all(values >= 0.0)
                and np.all(values <= 1.0)
                and np.isclose(
                    float(np.sum(values)),
                    1.0,
                    atol=1e-3,
                )
            )

            if values_are_probabilities:
                probabilities = values
            else:
                probabilities = self._softmax(
                    values
                )

            # Indeks 1 adalah kelas medis.
            return float(
                np.clip(
                    probabilities[1],
                    0.0,
                    1.0,
                )
            )

        raise ValueError(
            "Output model tidak didukung."
        )

    def predict(
        self,
        image: Image.Image,
    ) -> dict[str, Any]:
        input_tensor = (
            self._prepare_model_input(
                image
            )
        )

        with self.lock:
            self.interpreter.set_tensor(
                self.input_detail["index"],
                input_tensor,
            )

            start_time = time.perf_counter()

            self.interpreter.invoke()

            inference_time_ms = (
                time.perf_counter()
                - start_time
            ) * 1000.0

            raw_output = self.interpreter.get_tensor(
                self.output_detail["index"]
            ).copy()

        output_tensor = (
            self._dequantize_output(
                raw_output
            )
        )

        medical_probability = (
            self._extract_medical_probability(
                output_tensor
            )
        )

        non_medical_probability = (
            1.0 - medical_probability
        )

        if (
            medical_probability
            >= CLASSIFICATION_THRESHOLD
        ):
            predicted_index = 1
            selected_probability = (
                medical_probability
            )
        else:
            predicted_index = 0
            selected_probability = (
                non_medical_probability
            )

        class_name = (
            CLASS_NAMES[predicted_index]
        )

        class_label = (
            CLASS_LABELS[predicted_index]
        )

        if DEBUG_MODEL_OUTPUT:
            print("-" * 68)
            print(
                "DEBUG INPUT MIN/MAX :",
                float(np.min(input_tensor)),
                float(np.max(input_tensor)),
            )
            print(
                "DEBUG OUTPUT MODEL  :",
                output_tensor.reshape(-1).tolist(),
            )
            print(
                "PROB. NONMEDIS      :",
                non_medical_probability,
            )
            print(
                "PROB. MEDIS         :",
                medical_probability,
            )
            print(
                "HASIL               :",
                class_name,
            )
            print("-" * 68)

        return {
            "class_name": class_name,
            "class_label": class_label,
            "probability": round(
                selected_probability,
                6,
            ),
            "confidence_percent": round(
                selected_probability * 100.0,
                2,
            ),
            "class_probabilities": {
                "non_medis": round(
                    non_medical_probability,
                    6,
                ),
                "medis": round(
                    medical_probability,
                    6,
                ),
            },
            "inference_time_ms": round(
                inference_time_ms,
                2,
            ),
            "model_name": MODEL_NAME,
            "model_format": self.model_format,
        }


# ============================================================
# MEMUAT MODEL SATU KALI
# ============================================================

classifier = TFLiteClassifier(
    MODEL_PATH
)


# ============================================================
# APLIKASI FASTAPI
# ============================================================

app = FastAPI(
    title=(
        "Layanan Inferensi "
        "Klasifikasi Limbah"
    ),
    description=(
        "Layanan inferensi indikatif citra "
        "limbah medis dan nonmedis."
    ),
    version="1.1.0",
    docs_url="/docs",
    redoc_url=None,
)


# ============================================================
# ERROR HANDLER
# ============================================================

@app.exception_handler(HTTPException)
async def handle_http_exception(
    request,
    exception: HTTPException,
) -> JSONResponse:
    return create_error_response(
        str(exception.detail),
        exception.status_code,
    )


@app.exception_handler(
    RequestValidationError
)
async def handle_validation_exception(
    request,
    exception: RequestValidationError,
) -> JSONResponse:
    return create_error_response(
        (
            "Permintaan tidak valid. "
            "Gunakan multipart/form-data "
            "dengan field bernama image."
        ),
        422,
    )


@app.exception_handler(Exception)
async def handle_general_exception(
    request,
    exception: Exception,
) -> JSONResponse:
    print(
        "Kesalahan internal layanan inferensi:",
        repr(exception),
    )

    return create_error_response(
        (
            "Terjadi kesalahan internal "
            "pada layanan inferensi."
        ),
        500,
    )


# ============================================================
# ENDPOINT INFORMASI
# ============================================================

@app.get("/")
async def root() -> dict[str, Any]:
    return {
        "success": True,
        "message": (
            "Layanan inferensi aktif."
        ),
        "health_url": "/health",
        "documentation_url": "/docs",
    }


@app.get("/health")
async def health_check() -> dict[str, Any]:
    return {
        "success": True,
        "status": "ready",
        "model_name": MODEL_NAME,
        "model_format": (
            classifier.model_format
        ),
        "model_path": str(
            MODEL_PATH
        ),
        "input_shape": (
            classifier.input_detail["shape"]
            .astype(int)
            .tolist()
        ),
        "input_dtype": str(
            classifier.input_detail["dtype"]
        ),
        "output_shape": (
            classifier.output_detail["shape"]
            .astype(int)
            .tolist()
        ),
        "output_dtype": str(
            classifier.output_detail["dtype"]
        ),
        "preprocess_mode": PREPROCESS_MODE,
        "input_pixel_range": "0-255",
        "classification_threshold": (
            CLASSIFICATION_THRESHOLD
        ),
        "class_index_mapping": {
            "0": CLASS_NAMES[0],
            "1": CLASS_NAMES[1],
        },
        "class_label_mapping": {
            "0": CLASS_LABELS[0],
            "1": CLASS_LABELS[1],
        },
        "sigmoid_output_represents": (
            "probability_of_medis"
        ),
    }


# ============================================================
# ENDPOINT PREDIKSI
# ============================================================

@app.post("/predict")
async def predict_image(
    image: UploadFile = File(...),
) -> dict[str, Any]:
    content_type = (
        image.content_type or ""
    ).lower()

    if (
        content_type
        not in ALLOWED_CONTENT_TYPES
    ):
        await image.close()

        raise HTTPException(
            status_code=400,
            detail=(
                "Berkas citra tidak valid. "
                "Gunakan JPEG, JPG, atau PNG."
            ),
        )

    image_bytes = await image.read(
        MAX_FILE_SIZE + 1
    )

    await image.close()

    if not image_bytes:
        raise HTTPException(
            status_code=400,
            detail="Berkas citra kosong.",
        )

    if len(image_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail=(
                "Ukuran berkas melebihi "
                "batas maksimal 5 MB."
            ),
        )

    try:
        with Image.open(
            io.BytesIO(image_bytes)
        ) as source_image:
            source_image.load()

            if (
                source_image.format
                not in ALLOWED_IMAGE_FORMATS
            ):
                raise HTTPException(
                    status_code=400,
                    detail=(
                        "Isi berkas bukan citra "
                        "JPEG atau PNG yang valid."
                    ),
                )

            image_for_prediction = (
                source_image.copy()
            )

        prediction = await run_in_threadpool(
            classifier.predict,
            image_for_prediction,
        )

    except HTTPException:
        raise

    except UnidentifiedImageError as error:
        raise HTTPException(
            status_code=400,
            detail=(
                "Isi berkas bukan citra "
                "JPEG atau PNG yang valid."
            ),
        ) from error

    except OSError as error:
        raise HTTPException(
            status_code=400,
            detail=(
                "Berkas citra rusak "
                "atau tidak dapat dibaca."
            ),
        ) from error

    except (
        ValueError,
        TypeError,
    ) as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

    return {
        "success": True,
        "prediction": prediction,
    }


# ============================================================
# MENJALANKAN APLIKASI
# ============================================================

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app:app",
        host=HOST,
        port=PORT,
        reload=False,
    )
