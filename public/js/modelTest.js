"use strict";

(() => {
  /*
  |--------------------------------------------------------------------------
  | KONFIGURASI
  |--------------------------------------------------------------------------
  */

  const MAX_FILE_SIZE =
    4 * 1024 * 1024;

  const REQUEST_TIMEOUT_MS =
    75000;

  const HEALTH_TIMEOUT_MS =
    7000;

  const HEALTH_RECHECK_INTERVAL_MS =
    15000;

  const CAMERA_MAX_DIMENSION =
    1280;

  const CAMERA_TARGET_SIZE =
    1.5 * 1024 * 1024;

  const CAMERA_JPEG_QUALITY =
    0.82;

  const CAMERA_MIN_JPEG_QUALITY =
    0.5;

  const ALLOWED_MIME_TYPES =
    new Set([
      "image/jpeg",
      "image/jpg",
      "image/png",
    ]);

  const ALLOWED_EXTENSIONS =
    new Set([
      "jpg",
      "jpeg",
      "png",
    ]);

  const SOURCE_LABELS = {
    manual:
      "Unggah Manual",

    camera:
      "Foto Langsung",

    esp32cam:
      "Galeri ESP32-CAM",
  };

  const HISTORY_SOURCE_VALUES = {
    manual:
      "upload",

    camera:
      "camera",

    esp32cam:
      "esp32cam_gallery",
  };


  /*
  |--------------------------------------------------------------------------
  | ELEMEN HALAMAN
  |--------------------------------------------------------------------------
  */

  const elements = {
    predictionForm:
      document.getElementById(
        "predictionForm"
      ),

    imageInput:
      document.getElementById(
        "imageInput"
      ),

    cameraInput:
      document.getElementById(
        "cameraInput"
      ),

    chooseImageButton:
      document.getElementById(
        "chooseImageButton"
      ),

    openCameraButton:
      document.getElementById(
        "openCameraButton"
      ),

    refreshEspGalleryButton:
      document.getElementById(
        "refreshEspGalleryButton"
      ),

    dropZone:
      document.getElementById(
        "dropZone"
      ),

    sourceTabs:
      Array.from(
        document.querySelectorAll(
          "[data-source]"
        )
      ),

    sourcePanels:
      Array.from(
        document.querySelectorAll(
          "[data-source-panel]"
        )
      ),

    previewContainer:
      document.getElementById(
        "previewContainer"
      ),

    imagePreview:
      document.getElementById(
        "imagePreview"
      ),

    fileName:
      document.getElementById(
        "fileName"
      ),

    fileSize:
      document.getElementById(
        "fileSize"
      ),

    fileSource:
      document.getElementById(
        "fileSource"
      ),

    selectedSourceLabel:
      document.getElementById(
        "selectedSourceLabel"
      ),

    messageBox:
      document.getElementById(
        "messageBox"
      ),

    messageText:
      document.getElementById(
        "messageText"
      ),

    predictButton:
      document.getElementById(
        "predictButton"
      ),

    resetButton:
      document.getElementById(
        "resetButton"
      ),

    loadingIndicator:
      document.getElementById(
        "loadingIndicator"
      ),

    resultCard:
      document.getElementById(
        "resultCard"
      ),

    predictionLabel:
      document.getElementById(
        "predictionLabel"
      ),

    confidenceValue:
      document.getElementById(
        "confidenceValue"
      ),

    confidenceBar:
      document.getElementById(
        "confidenceBar"
      ),

    probabilityValue:
      document.getElementById(
        "probabilityValue"
      ),

    inferenceTimeValue:
      document.getElementById(
        "inferenceTimeValue"
      ),

    modelNameValue:
      document.getElementById(
        "modelNameValue"
      ),

    modelFormatValue:
      document.getElementById(
        "modelFormatValue"
      ),

    nonMedicalProbabilityValue:
      document.getElementById(
        "nonMedicalProbabilityValue"
      ),

    medicalProbabilityValue:
      document.getElementById(
        "medicalProbabilityValue"
      ),

    systemStatusBadge:
      document.getElementById(
        "systemStatusBadge"
      ),

    espGallery:
      document.getElementById(
        "espGallery"
      ),

    espImageCardTemplate:
      document.getElementById(
        "espImageCardTemplate"
      ),
  };


  /*
  |--------------------------------------------------------------------------
  | STATE
  |--------------------------------------------------------------------------
  */

  let selectedFile =
    null;

  let selectedSource =
    "manual";

  let selectedImageUrl =
    null;

  let previewObjectUrl =
    null;

  let selectedEspCard =
    null;

  let isPredicting =
    false;

  let isServiceReady =
    false;

  let serviceModelName =
    "MobileNetV2";

  let healthCheckPromise =
    null;

  let lastHealthCheckAt =
    0;

  let dragDepth =
    0;


  /*
  |--------------------------------------------------------------------------
  | UTILITAS BERKAS
  |--------------------------------------------------------------------------
  */

  function getFileExtension(
    filename = ""
  ) {
    const parts =
      filename
        .toLowerCase()
        .split(".");

    return parts.length > 1
      ? parts.pop()
      : "";
  }


  function formatFileSize(
    bytes
  ) {
    if (
      !Number.isFinite(bytes)
      || bytes < 0
    ) {
      return "-";
    }

    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (
      bytes
      < 1024 * 1024
    ) {
      return `${
        (
          bytes / 1024
        ).toFixed(1)
      } KB`;
    }

    return `${
      (
        bytes
        / (1024 * 1024)
      ).toFixed(2)
    } MB`;
  }


  function clampProbability(
    value
  ) {
    const numericValue =
      Number(value);

    if (
      !Number.isFinite(
        numericValue
      )
    ) {
      return 0;
    }

    return Math.min(
      1,
      Math.max(
        0,
        numericValue
      )
    );
  }


  function formatProbability(
    value
  ) {
    return clampProbability(
      value
    ).toFixed(6);
  }


  function formatPercentage(
    value
  ) {
    return `${
      (
        clampProbability(value)
        * 100
      ).toFixed(2)
    }%`;
  }


  function revokePreviewObjectUrl() {
    if (!previewObjectUrl) {
      return;
    }

    URL.revokeObjectURL(
      previewObjectUrl
    );

    previewObjectUrl =
      null;
  }


  /*
  |--------------------------------------------------------------------------
  | KOMPRESI FOTO KAMERA
  |--------------------------------------------------------------------------
  */

  function canvasToJpegBlob(
    canvas,
    quality
  ) {
    return new Promise(
      (
        resolve,
        reject
      ) => {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(
                new Error(
                  "Citra kamera gagal dikompresi."
                )
              );

              return;
            }

            resolve(blob);
          },
          "image/jpeg",
          quality
        );
      }
    );
  }


  async function decodeImageFile(
    file
  ) {
    if (
      typeof window.createImageBitmap
      === "function"
    ) {
      let bitmap;

      try {
        bitmap =
          await window.createImageBitmap(
            file,
            {
              imageOrientation:
                "from-image",
            }
          );
      } catch {
        bitmap =
          await window.createImageBitmap(
            file
          );
      }

      return {
        source:
          bitmap,

        width:
          bitmap.width,

        height:
          bitmap.height,

        cleanup:
          () => {
            if (
              typeof bitmap.close
              === "function"
            ) {
              bitmap.close();
            }
          },
      };
    }

    return new Promise(
      (
        resolve,
        reject
      ) => {
        const objectUrl =
          URL.createObjectURL(
            file
          );

        const image =
          new Image();

        image.onload =
          () => {
            resolve({
              source:
                image,

              width:
                image.naturalWidth,

              height:
                image.naturalHeight,

              cleanup:
                () => {
                  URL.revokeObjectURL(
                    objectUrl
                  );
                },
            });
          };

        image.onerror =
          () => {
            URL.revokeObjectURL(
              objectUrl
            );

            reject(
              new Error(
                "Foto kamera tidak dapat dibaca."
              )
            );
          };

        image.src =
          objectUrl;
      }
    );
  }


  async function optimizeCameraImage(
    file
  ) {
    if (
      !(file instanceof File)
    ) {
      throw new Error(
        "Foto kamera tidak tersedia."
      );
    }

    const extension =
      getFileExtension(
        file.name
      );

    const mimeType =
      String(
        file.type || ""
      ).toLowerCase();

    if (
      !ALLOWED_MIME_TYPES.has(
        mimeType
      )
      || !ALLOWED_EXTENSIONS.has(
        extension
      )
    ) {
      throw new Error(
        "Format foto kamera tidak didukung. "
        + "Gunakan JPEG, JPG, atau PNG."
      );
    }

    const decodedImage =
      await decodeImageFile(
        file
      );

    try {
      const originalWidth =
        Number(
          decodedImage.width
        );

      const originalHeight =
        Number(
          decodedImage.height
        );

      if (
        !Number.isFinite(
          originalWidth
        )
        || !Number.isFinite(
          originalHeight
        )
        || originalWidth <= 0
        || originalHeight <= 0
      ) {
        throw new Error(
          "Ukuran foto kamera tidak valid."
        );
      }

      const largestDimension =
        Math.max(
          originalWidth,
          originalHeight
        );

      const resizeScale =
        Math.min(
          1,
          CAMERA_MAX_DIMENSION
          / largestDimension
        );

      const targetWidth =
        Math.max(
          1,
          Math.round(
            originalWidth
            * resizeScale
          )
        );

      const targetHeight =
        Math.max(
          1,
          Math.round(
            originalHeight
            * resizeScale
          )
        );

      const canvas =
        document.createElement(
          "canvas"
        );

      canvas.width =
        targetWidth;

      canvas.height =
        targetHeight;

      const context =
        canvas.getContext(
          "2d",
          {
            alpha: false,
          }
        )
        || canvas.getContext(
          "2d"
        );

      if (!context) {
        throw new Error(
          "Browser tidak mendukung "
          + "pemrosesan citra kamera."
        );
      }

      context.imageSmoothingEnabled =
        true;

      context.imageSmoothingQuality =
        "high";

      context.drawImage(
        decodedImage.source,
        0,
        0,
        targetWidth,
        targetHeight
      );

      let currentQuality =
        CAMERA_JPEG_QUALITY;

      let compressedBlob =
        await canvasToJpegBlob(
          canvas,
          currentQuality
        );

      while (
        compressedBlob.size
          > CAMERA_TARGET_SIZE
        && currentQuality
          > CAMERA_MIN_JPEG_QUALITY
      ) {
        currentQuality =
          Math.max(
            CAMERA_MIN_JPEG_QUALITY,
            currentQuality - 0.08
          );

        compressedBlob =
          await canvasToJpegBlob(
            canvas,
            currentQuality
          );
      }

      if (
        compressedBlob.size
        > MAX_FILE_SIZE
      ) {
        throw new Error(
          "Foto kamera masih terlalu besar "
          + "setelah dikompresi."
        );
      }

      const originalFileName =
        file.name
        || `kamera-${Date.now()}.jpg`;

      const fileNameWithoutExtension =
        originalFileName.replace(
          /\.[^/.]+$/,
          ""
        );

      return new File(
        [
          compressedBlob,
        ],
        `${
          fileNameWithoutExtension
        }-optimized.jpg`,
        {
          type:
            "image/jpeg",

          lastModified:
            Date.now(),
        }
      );
    } finally {
      decodedImage.cleanup();
    }
  }


  /*
  |--------------------------------------------------------------------------
  | STATUS SISTEM
  |--------------------------------------------------------------------------
  */

  function setSystemStatus(
    message,
    state = "checking"
  ) {
    if (
      !elements.systemStatusBadge
    ) {
      return;
    }

    elements.systemStatusBadge.textContent =
      message;

    elements.systemStatusBadge.classList.remove(
      "is-ready",
      "is-success",
      "is-error"
    );

    if (
      state === "ready"
    ) {
      elements.systemStatusBadge.classList.add(
        "is-ready",
        "is-success"
      );

      return;
    }

    if (
      state === "error"
    ) {
      elements.systemStatusBadge.classList.add(
        "is-error"
      );
    }
  }


  function showReadyStatus() {
    setSystemStatus(
      `Siap • ${serviceModelName}`,
      "ready"
    );
  }


  /*
  |--------------------------------------------------------------------------
  | PESAN SISTEM
  |--------------------------------------------------------------------------
  */

  function hideMessage() {
    if (
      !elements.messageBox
    ) {
      return;
    }

    elements.messageBox.hidden =
      true;

    elements.messageBox.classList.remove(
      "is-success",
      "is-error",
      "is-warning",
      "is-invalid"
    );

    if (
      elements.messageText
    ) {
      elements.messageText.textContent =
        "";
    }
  }


  function showMessage(
    message,
    type = "error"
  ) {
    if (
      !elements.messageBox
      || !elements.messageText
    ) {
      return;
    }

    elements.messageText.textContent =
      message;

    elements.messageBox.hidden =
      false;

    elements.messageBox.classList.remove(
      "is-success",
      "is-error",
      "is-warning",
      "is-invalid"
    );

    if (
      type === "success"
    ) {
      elements.messageBox.classList.add(
        "is-success"
      );

      return;
    }

    if (
      type === "warning"
    ) {
      elements.messageBox.classList.add(
        "is-warning"
      );

      return;
    }

    elements.messageBox.classList.add(
      "is-error"
    );
  }


  /*
  |--------------------------------------------------------------------------
  | HASIL PREDIKSI
  |--------------------------------------------------------------------------
  */

  function clearResult() {
    if (
      elements.resultCard
    ) {
      elements.resultCard.hidden =
        true;
    }

    if (
      elements.predictionLabel
    ) {
      elements.predictionLabel.textContent =
        "-";
    }

    if (
      elements.confidenceValue
    ) {
      elements.confidenceValue.textContent =
        "0%";
    }

    if (
      elements.confidenceBar
    ) {
      elements.confidenceBar.style.width =
        "0%";
    }

    if (
      elements.probabilityValue
    ) {
      elements.probabilityValue.textContent =
        "-";
    }

    if (
      elements.inferenceTimeValue
    ) {
      elements.inferenceTimeValue.textContent =
        "-";
    }

    if (
      elements.modelNameValue
    ) {
      elements.modelNameValue.textContent =
        "-";
    }

    if (
      elements.modelFormatValue
    ) {
      elements.modelFormatValue.textContent =
        "-";
    }

    if (
      elements.nonMedicalProbabilityValue
    ) {
      elements.nonMedicalProbabilityValue.textContent =
        "-";
    }

    if (
      elements.medicalProbabilityValue
    ) {
      elements.medicalProbabilityValue.textContent =
        "-";
    }
  }


  /*
  |--------------------------------------------------------------------------
  | VALIDASI CITRA
  |--------------------------------------------------------------------------
  */

  function validateFile(
    file
  ) {
    if (
      !(file instanceof File)
    ) {
      return (
        "Berkas citra tidak ditemukan."
      );
    }

    const extension =
      getFileExtension(
        file.name
      );

    const mimeType =
      String(
        file.type || ""
      ).toLowerCase();

    if (
      !ALLOWED_MIME_TYPES.has(
        mimeType
      )
      || !ALLOWED_EXTENSIONS.has(
        extension
      )
    ) {
      return (
        "Format berkas tidak didukung. "
        + "Gunakan JPEG, JPG, atau PNG."
      );
    }

    if (
      file.size <= 0
    ) {
      return (
        "Berkas citra kosong atau "
        + "tidak dapat dibaca."
      );
    }

    if (
      file.size > MAX_FILE_SIZE
    ) {
      return (
        "Ukuran citra melebihi "
        + "batas maksimal 4 MB."
      );
    }

    return null;
  }


  /*
  |--------------------------------------------------------------------------
  | STATUS TOMBOL
  |--------------------------------------------------------------------------
  */

  function updateActionButtons() {
    const hasFile =
      selectedFile instanceof File;

    if (
      elements.predictButton
    ) {
      elements.predictButton.disabled =
        !hasFile
        || isPredicting
        || !isServiceReady;
    }

    if (
      elements.resetButton
    ) {
      elements.resetButton.disabled =
        !hasFile
        && !isPredicting;
    }

    if (
      elements.chooseImageButton
    ) {
      elements.chooseImageButton.disabled =
        isPredicting;
    }

    if (
      elements.openCameraButton
    ) {
      elements.openCameraButton.disabled =
        isPredicting;
    }

    if (
      elements.refreshEspGalleryButton
    ) {
      elements.refreshEspGalleryButton.disabled =
        isPredicting;
    }

    elements.sourceTabs.forEach(
      (tab) => {
        tab.disabled =
          isPredicting;
      }
    );
  }


  function setPredictButtonLabel(
    label
  ) {
    if (
      !elements.predictButton
    ) {
      return;
    }

    const textNode =
      Array.from(
        elements.predictButton.childNodes
      ).find(
        (node) =>
          node.nodeType
          === Node.TEXT_NODE
      );

    if (
      textNode
    ) {
      textNode.textContent =
        `\n                  ${label}\n                `;
    }
  }


  function setLoading(
    isLoading
  ) {
    isPredicting =
      isLoading;

    if (
      elements.loadingIndicator
    ) {
      elements.loadingIndicator.hidden =
        !isLoading;
    }

    setPredictButtonLabel(
      isLoading
        ? "Memproses Citra"
        : "Jalankan Prediksi"
    );

    updateActionButtons();
  }


  /*
  |--------------------------------------------------------------------------
  | PRATINJAU CITRA
  |--------------------------------------------------------------------------
  */

  function showPreview(
    file,
    source
  ) {
    revokePreviewObjectUrl();

    previewObjectUrl =
      URL.createObjectURL(
        file
      );

    if (
      elements.imagePreview
    ) {
      elements.imagePreview.src =
        previewObjectUrl;
    }

    if (
      elements.fileName
    ) {
      elements.fileName.textContent =
        file.name;
    }

    if (
      elements.fileSize
    ) {
      elements.fileSize.textContent =
        formatFileSize(
          file.size
        );
    }

    const sourceLabel =
      SOURCE_LABELS[source]
      || source;

    if (
      elements.fileSource
    ) {
      elements.fileSource.textContent =
        sourceLabel;
    }

    if (
      elements.selectedSourceLabel
    ) {
      elements.selectedSourceLabel.textContent =
        sourceLabel;
    }

    if (
      elements.previewContainer
    ) {
      elements.previewContainer.hidden =
        false;
    }
  }


  function clearSelectedEspCard() {
    if (
      !selectedEspCard
    ) {
      return;
    }

    selectedEspCard.classList.remove(
      "is-selected"
    );

    selectedEspCard =
      null;
  }


  function selectFile(
    file,
    source = "manual",
    options = {}
  ) {
    const validationError =
      validateFile(
        file
      );

    if (
      validationError
    ) {
      selectedFile =
        null;

      selectedImageUrl =
        null;

      showMessage(
        validationError,
        "error"
      );

      clearResult();
      updateActionButtons();

      if (
        elements.dropZone
      ) {
        elements.dropZone.classList.add(
          "is-invalid"
        );
      }

      return false;
    }

    selectedFile =
      file;

    selectedSource =
      source;

    selectedImageUrl =
      typeof options.imageUrl
        === "string"
        && options.imageUrl.trim()
          ? options.imageUrl.trim()
          : null;

    if (
      source !== "esp32cam"
    ) {
      clearSelectedEspCard();
    }

    if (
      elements.dropZone
    ) {
      elements.dropZone.classList.remove(
        "is-invalid"
      );
    }

    hideMessage();
    clearResult();

    showPreview(
      file,
      source
    );

    updateActionButtons();

    return true;
  }


  function clearSelectedFile() {
    selectedFile =
      null;

    selectedSource =
      "manual";

    selectedImageUrl =
      null;

    revokePreviewObjectUrl();

    if (
      elements.imageInput
    ) {
      elements.imageInput.value =
        "";
    }

    if (
      elements.cameraInput
    ) {
      elements.cameraInput.value =
        "";
    }

    if (
      elements.imagePreview
    ) {
      elements.imagePreview.removeAttribute(
        "src"
      );
    }

    if (
      elements.previewContainer
    ) {
      elements.previewContainer.hidden =
        true;
    }

    if (
      elements.fileName
    ) {
      elements.fileName.textContent =
        "-";
    }

    if (
      elements.fileSize
    ) {
      elements.fileSize.textContent =
        "-";
    }

    if (
      elements.fileSource
    ) {
      elements.fileSource.textContent =
        "-";
    }

    if (
      elements.selectedSourceLabel
    ) {
      elements.selectedSourceLabel.textContent =
        SOURCE_LABELS.manual;
    }

    clearSelectedEspCard();

    if (
      elements.dropZone
    ) {
      elements.dropZone.classList.remove(
        "is-dragging",
        "is-invalid"
      );
    }

    dragDepth =
      0;

    clearResult();
    hideMessage();
    updateActionButtons();
  }


  /*
  |--------------------------------------------------------------------------
  | TAB SUMBER CITRA
  |--------------------------------------------------------------------------
  */

  function activateSource(
    source
  ) {
    if (
      isPredicting
    ) {
      return;
    }

    elements.sourceTabs.forEach(
      (tab) => {
        const isActive =
          tab.dataset.source
          === source;

        tab.classList.toggle(
          "source-tab--active",
          isActive
        );

        tab.classList.toggle(
          "is-active",
          isActive
        );

        tab.setAttribute(
          "aria-selected",
          String(isActive)
        );

        tab.tabIndex =
          isActive
            ? 0
            : -1;
      }
    );

    elements.sourcePanels.forEach(
      (panel) => {
        const isActive =
          panel.dataset.sourcePanel
          === source;

        panel.hidden =
          !isActive;

        panel.classList.toggle(
          "source-panel--active",
          isActive
        );

        panel.classList.toggle(
          "is-active",
          isActive
        );
      }
    );

    if (
      source === "esp32cam"
    ) {
      loadEspGallery();
    }
  }


  /*
  |--------------------------------------------------------------------------
  | GALERI ESP32-CAM
  |--------------------------------------------------------------------------
  */

  function normalizeGalleryImages(
    payload
  ) {
    const images =
      Array.isArray(payload)
        ? payload
        : payload?.images;

    if (
      !Array.isArray(images)
    ) {
      return [];
    }

    return images
      .map(
        (image) => {
          if (
            typeof image
            === "string"
          ) {
            const name =
              image
                .split("/")
                .pop()
              || "citra-esp32cam.jpg";

            return {
              name,

              url:
                image.startsWith("/")
                  ? image
                  : (
                      "/img/esp32cam/"
                      + encodeURIComponent(
                        image
                      )
                    ),
            };
          }

          if (
            !image
            || typeof image
              !== "object"
          ) {
            return null;
          }

          const url =
            image.url
            || image.path
            || image.src;

          if (!url) {
            return null;
          }

          return {
            name:
              image.name
              || image.filename
              || url
                .split("/")
                .pop()
              || "citra-esp32cam.jpg",

            url,
          };
        }
      )
      .filter(Boolean);
  }


  function showGalleryState(
    message,
    isError = false
  ) {
    if (
      !elements.espGallery
    ) {
      return;
    }

    elements.espGallery.innerHTML =
      "";

    const state =
      document.createElement(
        "div"
      );

    state.className =
      "esp-gallery__empty";

    const title =
      document.createElement(
        "strong"
      );

    title.textContent =
      isError
        ? "Galeri tidak dapat dimuat"
        : "Belum ada citra ESP32-CAM";

    const description =
      document.createElement(
        "span"
      );

    description.textContent =
      message;

    state.append(
      title,
      description
    );

    elements.espGallery.appendChild(
      state
    );
  }


  async function createFileFromGalleryImage(
    image
  ) {
    const response =
      await fetch(
        image.url,
        {
          cache:
            "no-store",
        }
      );

    if (
      !response.ok
    ) {
      throw new Error(
        `Citra tidak dapat dibaca (${response.status}).`
      );
    }

    const blob =
      await response.blob();

    const mimeType =
      blob.type
      || "image/jpeg";

    return new File(
      [
        blob,
      ],
      image.name,
      {
        type:
          mimeType,

        lastModified:
          Date.now(),
      }
    );
  }


  function renderEspGallery(
    images
  ) {
    if (
      !elements.espGallery
    ) {
      return;
    }

    elements.espGallery.innerHTML =
      "";

    if (
      images.length === 0
    ) {
      showGalleryState(
        "Tambahkan citra ke folder "
        + "public/img/esp32cam agar "
        + "dapat dipilih pada halaman ini."
      );

      return;
    }

    images.forEach(
      (image) => {
        let card;

        if (
          elements.espImageCardTemplate
        ) {
          card =
            elements
              .espImageCardTemplate
              .content
              .firstElementChild
              .cloneNode(true);
        } else {
          card =
            document.createElement(
              "button"
            );

          card.type =
            "button";

          card.className =
            "esp-image-card";

          card.innerHTML = `
            <span class="esp-image-card__preview">
              <img src="" alt="">
            </span>

            <span class="esp-image-card__content">
              <strong></strong>
              <small>Citra ESP32-CAM</small>
            </span>
          `;
        }

        const imageElement =
          card.querySelector(
            "img"
          );

        const nameElement =
          card.querySelector(
            "strong"
          );

        if (
          !imageElement
          || !nameElement
        ) {
          return;
        }

        imageElement.src =
          image.url;

        imageElement.alt =
          `Citra ESP32-CAM ${image.name}`;

        imageElement.loading =
          "lazy";

        nameElement.textContent =
          image.name;

        imageElement.addEventListener(
          "error",
          () => {
            card.remove();

            if (
              !elements
                .espGallery
                .children
                .length
            ) {
              showGalleryState(
                "Daftar citra ditemukan, "
                + "tetapi berkasnya "
                + "tidak dapat dimuat.",
                true
              );
            }
          }
        );

        card.addEventListener(
          "click",
          async () => {
            if (
              isPredicting
            ) {
              return;
            }

            try {
              card.disabled =
                true;

              showMessage(
                "Mengambil citra dari "
                + "galeri ESP32-CAM...",
                "warning"
              );

              const file =
                await createFileFromGalleryImage(
                  image
                );

              const fileSelected =
                selectFile(
                  file,
                  "esp32cam",
                  {
                    imageUrl:
                      image.url,
                  }
                );

              if (
                fileSelected
              ) {
                clearSelectedEspCard();

                selectedEspCard =
                  card;

                card.classList.add(
                  "is-selected"
                );
              }
            } catch (error) {
              showMessage(
                error.message
                || (
                  "Citra ESP32-CAM "
                  + "tidak dapat dipilih."
                ),
                "error"
              );
            } finally {
              card.disabled =
                false;
            }
          }
        );

        elements.espGallery.appendChild(
          card
        );
      }
    );
  }


  async function loadEspGallery() {
    if (
      !elements.espGallery
    ) {
      return;
    }

    showGalleryState(
      "Memuat daftar citra ESP32-CAM..."
    );

    if (
      elements.refreshEspGalleryButton
    ) {
      elements.refreshEspGalleryButton.disabled =
        true;
    }

    try {
      const response =
        await fetch(
          "/api/esp32cam-images",
          {
            headers: {
              Accept:
                "application/json",
            },

            cache:
              "no-store",
          }
        );

      const payload =
        await response
          .json()
          .catch(
            () => null
          );

      if (
        !response.ok
      ) {
        throw new Error(
          payload?.message
          || (
            "Endpoint galeri "
            + "ESP32-CAM belum tersedia."
          )
        );
      }

      renderEspGallery(
        normalizeGalleryImages(
          payload
        )
      );
    } catch (error) {
      showGalleryState(
        error.message
        || (
          "Galeri ESP32-CAM "
          + "tidak dapat dimuat."
        ),
        true
      );
    } finally {
      if (
        elements.refreshEspGalleryButton
      ) {
        elements.refreshEspGalleryButton.disabled =
          isPredicting;
      }
    }
  }


  /*
  |--------------------------------------------------------------------------
  | PENGOLAHAN HASIL PREDIKSI
  |--------------------------------------------------------------------------
  */

  function resolveClassProbabilities(
    prediction
  ) {
    const supplied =
      prediction?.class_probabilities;

    if (
      supplied
      && typeof supplied
        === "object"
    ) {
      return {
        nonMedical:
          clampProbability(
            supplied.non_medis
          ),

        medical:
          clampProbability(
            supplied.medis
          ),
      };
    }

    const selectedProbability =
      clampProbability(
        prediction?.probability
      );

    if (
      prediction?.class_name
      === "medis"
    ) {
      return {
        nonMedical:
          1 - selectedProbability,

        medical:
          selectedProbability,
      };
    }

    return {
      nonMedical:
        selectedProbability,

      medical:
        1 - selectedProbability,
    };
  }


  function displayPrediction(
    prediction
  ) {
    const selectedProbability =
      clampProbability(
        prediction.probability
      );

    const rawConfidence =
      Number(
        prediction.confidence_percent
      );

    const confidencePercent =
      Number.isFinite(
        rawConfidence
      )
        ? rawConfidence
        : (
            selectedProbability
            * 100
          );

    const classProbabilities =
      resolveClassProbabilities(
        prediction
      );

    if (
      elements.predictionLabel
    ) {
      elements.predictionLabel.textContent =
        prediction.class_label
        || prediction.class_name
        || "-";
    }

    if (
      elements.confidenceValue
    ) {
      elements.confidenceValue.textContent =
        `${
          confidencePercent.toFixed(2)
        }%`;
    }

    if (
      elements.confidenceBar
    ) {
      elements.confidenceBar.style.width =
        `${
          Math.min(
            100,
            Math.max(
              0,
              confidencePercent
            )
          )
        }%`;
    }

    if (
      elements.probabilityValue
    ) {
      elements.probabilityValue.textContent =
        formatProbability(
          selectedProbability
        );
    }

    if (
      elements.nonMedicalProbabilityValue
    ) {
      const probability =
        classProbabilities.nonMedical;

      elements.nonMedicalProbabilityValue.textContent =
        `${
          formatPercentage(
            probability
          )
        } (${
          formatProbability(
            probability
          )
        })`;
    }

    if (
      elements.medicalProbabilityValue
    ) {
      const probability =
        classProbabilities.medical;

      elements.medicalProbabilityValue.textContent =
        `${
          formatPercentage(
            probability
          )
        } (${
          formatProbability(
            probability
          )
        })`;
    }

    if (
      elements.inferenceTimeValue
    ) {
      const inferenceTime =
        Number(
          prediction.inference_time_ms
        );

      elements.inferenceTimeValue.textContent =
        Number.isFinite(
          inferenceTime
        )
          ? `${
              inferenceTime.toFixed(2)
            } ms`
          : "-";
    }

    if (
      elements.modelNameValue
    ) {
      elements.modelNameValue.textContent =
        prediction.model_name
        || "-";
    }

    if (
      elements.modelFormatValue
    ) {
      elements.modelFormatValue.textContent =
        prediction.model_format
        || "-";
    }

    if (
      elements.resultCard
    ) {
      elements.resultCard.hidden =
        false;

      window.requestAnimationFrame(
        () => {
          elements.resultCard.scrollIntoView(
            {
              behavior:
                "smooth",

              block:
                "start",
            }
          );
        }
      );
    }
  }


  /*
  |--------------------------------------------------------------------------
  | PEMBACA RESPONS JSON
  |--------------------------------------------------------------------------
  */

  async function readJsonResponse(
    response
  ) {
    const responseText =
      await response.text();

    if (
      !responseText
    ) {
      return null;
    }

    try {
      return JSON.parse(
        responseText
      );
    } catch {
      return null;
    }
  }


  /*
  |--------------------------------------------------------------------------
  | PEMERIKSAAN KESEHATAN
  |--------------------------------------------------------------------------
  */

  async function performHealthCheck(
    showErrorMessage
  ) {
    setSystemStatus(
      "Memeriksa layanan",
      "checking"
    );

    updateActionButtons();

    const controller =
      new AbortController();

    const timeoutId =
      window.setTimeout(
        () => {
          controller.abort();
        },
        HEALTH_TIMEOUT_MS
      );

    try {
      const response =
        await fetch(
          "/api/health",
          {
            method:
              "GET",

            headers: {
              Accept:
                "application/json",
            },

            cache:
              "no-store",

            signal:
              controller.signal,
          }
        );

      const payload =
        await readJsonResponse(
          response
        );

      if (
        !response.ok
        || payload?.success !== true
        || payload?.status !== "ready"
      ) {
        throw new Error(
          payload?.message
          || (
            "Layanan inferensi "
            + "belum siap digunakan."
          )
        );
      }

      isServiceReady =
        true;

      serviceModelName =
        payload.model_name
        || "MobileNetV2";

      lastHealthCheckAt =
        Date.now();

      showReadyStatus();

      return true;
    } catch (error) {
      isServiceReady =
        false;

      setSystemStatus(
        "Layanan tidak tersedia",
        "error"
      );

      if (
        showErrorMessage
      ) {
        const message =
          error.name
          === "AbortError"
            ? (
                "Pemeriksaan layanan "
                + "melewati batas waktu. "
                + "Coba beberapa saat lagi."
              )
            : (
                error.message
                || (
                  "FastAPI dan model "
                  + "tidak dapat dihubungi."
                )
              );

        showMessage(
          message,
          "error"
        );
      }

      return false;
    } finally {
      window.clearTimeout(
        timeoutId
      );

      updateActionButtons();
    }
  }


  function checkSystemHealth(
    options = {}
  ) {
    const {
      showErrorMessage = false,
      force = false,
    } = options;

    const recentlyChecked =
      Date.now()
      - lastHealthCheckAt
      < HEALTH_RECHECK_INTERVAL_MS;

    if (
      !force
      && isServiceReady
      && recentlyChecked
    ) {
      showReadyStatus();
      updateActionButtons();

      return Promise.resolve(
        true
      );
    }

    if (
      healthCheckPromise
    ) {
      return healthCheckPromise;
    }

    healthCheckPromise =
      performHealthCheck(
        showErrorMessage
      ).finally(
        () => {
          healthCheckPromise =
            null;
        }
      );

    return healthCheckPromise;
  }


  /*
  |--------------------------------------------------------------------------
  | KIRIM PREDIKSI
  |--------------------------------------------------------------------------
  */

  async function submitPrediction() {
    if (
      isPredicting
    ) {
      return;
    }

    if (
      !(selectedFile instanceof File)
    ) {
      showMessage(
        "Pilih citra terlebih dahulu "
        + "sebelum menjalankan prediksi.",
        "warning"
      );

      return;
    }

    const validationError =
      validateFile(
        selectedFile
      );

    if (
      validationError
    ) {
      showMessage(
        validationError,
        "error"
      );

      return;
    }

    if (
      !isServiceReady
    ) {
      const serviceReady =
        await checkSystemHealth({
          showErrorMessage:
            true,

          force:
            true,
        });

      if (
        !serviceReady
      ) {
        return;
      }
    }

    clearResult();
    hideMessage();
    setLoading(true);

    setSystemStatus(
      "Memproses citra",
      "checking"
    );

    const controller =
      new AbortController();

    const timeoutId =
      window.setTimeout(
        () => {
          controller.abort();
        },
        REQUEST_TIMEOUT_MS
      );

    try {
      const formData =
        new FormData();

      formData.append(
        "image",
        selectedFile,
        selectedFile.name
      );

      formData.append(
        "source",
        HISTORY_SOURCE_VALUES[
          selectedSource
        ]
        || "upload"
      );

      if (
        selectedImageUrl
      ) {
        formData.append(
          "image_url",
          selectedImageUrl
        );
      }

      const response =
        await fetch(
          "/api/predict",
          {
            method:
              "POST",

            body:
              formData,

            signal:
              controller.signal,
          }
        );

      const payload =
        await readJsonResponse(
          response
        );

      if (
        !response.ok
      ) {
        const requestError =
          new Error(
            payload?.message
            || (
              "Prediksi gagal dengan "
              + `status ${response.status}.`
            )
          );

        requestError.statusCode =
          response.status;

        throw requestError;
      }

      if (
        !payload?.success
        || !payload?.prediction
      ) {
        const responseError =
          new Error(
            "Respons layanan prediksi "
            + "tidak memiliki format "
            + "yang valid."
          );

        responseError.statusCode =
          502;

        throw responseError;
      }

      displayPrediction(
        payload.prediction
      );

      isServiceReady =
        true;

      lastHealthCheckAt =
        Date.now();

      serviceModelName =
        payload
          .prediction
          .model_name
        || serviceModelName;

      showMessage(
        payload.history_id
          ? (
              "Prediksi berhasil dilakukan "
              + "dan riwayat telah disimpan."
            )
          : (
              "Prediksi berhasil dilakukan."
            ),
        "success"
      );

      showReadyStatus();
    } catch (error) {
      const serviceUnavailable =
        error.name
          === "AbortError"
        || !error.statusCode
        || [
          502,
          503,
          504,
        ].includes(
          error.statusCode
        );

      if (
        error.name
        === "AbortError"
      ) {
        showMessage(
          "Waktu permintaan habis. "
          + "Periksa koneksi internet, "
          + "kemudian coba kembali.",
          "error"
        );
      } else {
        showMessage(
          error.message
          || (
            "Terjadi kesalahan saat "
            + "menjalankan prediksi."
          ),
          "error"
        );
      }

      if (
        serviceUnavailable
      ) {
        isServiceReady =
          false;

        setSystemStatus(
          "Layanan tidak tersedia",
          "error"
        );
      } else {
        isServiceReady =
          true;

        showReadyStatus();
      }
    } finally {
      window.clearTimeout(
        timeoutId
      );

      setLoading(false);
    }
  }


  /*
  |--------------------------------------------------------------------------
  | DRAG AND DROP
  |--------------------------------------------------------------------------
  */

  function handleDroppedFiles(
    fileList
  ) {
    if (
      !fileList
      || fileList.length === 0
    ) {
      return;
    }

    if (
      fileList.length > 1
    ) {
      showMessage(
        "Pilih hanya satu citra "
        + "untuk setiap proses pengujian.",
        "warning"
      );

      return;
    }

    activateSource(
      "manual"
    );

    selectFile(
      fileList[0],
      "manual"
    );
  }


  /*
  |--------------------------------------------------------------------------
  | EVENT TAB SUMBER CITRA
  |--------------------------------------------------------------------------
  */

  function bindSourceTabs() {
    elements.sourceTabs.forEach(
      (
        tab,
        index
      ) => {
        tab.addEventListener(
          "click",
          () => {
            activateSource(
              tab.dataset.source
            );
          }
        );

        tab.addEventListener(
          "keydown",
          (event) => {
            if (
              ![
                "ArrowLeft",
                "ArrowRight",
              ].includes(
                event.key
              )
            ) {
              return;
            }

            event.preventDefault();

            const direction =
              event.key
              === "ArrowRight"
                ? 1
                : -1;

            const nextIndex =
              (
                index
                + direction
                + elements
                  .sourceTabs
                  .length
              )
              %
              elements
                .sourceTabs
                .length;

            const nextTab =
              elements.sourceTabs[
                nextIndex
              ];

            nextTab.focus();

            activateSource(
              nextTab.dataset.source
            );
          }
        );
      }
    );
  }


  /*
  |--------------------------------------------------------------------------
  | EVENT UNGGAH MANUAL
  |--------------------------------------------------------------------------
  */

  function bindManualUpload() {
    elements.chooseImageButton
      ?.addEventListener(
        "click",
        (event) => {
          event.stopPropagation();

          elements.imageInput
            ?.click();
        }
      );

    elements.imageInput
      ?.addEventListener(
        "change",
        (event) => {
          const [file] =
            event.target.files
            || [];

          if (
            file
          ) {
            selectFile(
              file,
              "manual"
            );
          }
        }
      );

    elements.dropZone
      ?.addEventListener(
        "click",
        (event) => {
          if (
            event.target.closest(
              "button"
            )
          ) {
            return;
          }

          elements.imageInput
            ?.click();
        }
      );

    elements.dropZone
      ?.addEventListener(
        "keydown",
        (event) => {
          if (
            event.key === "Enter"
            || event.key === " "
          ) {
            event.preventDefault();

            elements.imageInput
              ?.click();
          }
        }
      );

    [
      "dragenter",
      "dragover",
      "dragleave",
      "drop",
    ].forEach(
      (eventName) => {
        elements.dropZone
          ?.addEventListener(
            eventName,
            (event) => {
              event.preventDefault();
              event.stopPropagation();
            }
          );
      }
    );

    elements.dropZone
      ?.addEventListener(
        "dragenter",
        () => {
          dragDepth +=
            1;

          elements.dropZone.classList.add(
            "is-dragging"
          );
        }
      );

    elements.dropZone
      ?.addEventListener(
        "dragover",
        (event) => {
          event.dataTransfer.dropEffect =
            "copy";
        }
      );

    elements.dropZone
      ?.addEventListener(
        "dragleave",
        () => {
          dragDepth =
            Math.max(
              0,
              dragDepth - 1
            );

          if (
            dragDepth === 0
          ) {
            elements.dropZone.classList.remove(
              "is-dragging"
            );
          }
        }
      );

    elements.dropZone
      ?.addEventListener(
        "drop",
        (event) => {
          dragDepth =
            0;

          elements.dropZone.classList.remove(
            "is-dragging"
          );

          handleDroppedFiles(
            event.dataTransfer.files
          );
        }
      );
  }


  /*
  |--------------------------------------------------------------------------
  | EVENT KAMERA
  |--------------------------------------------------------------------------
  */

  function bindCamera() {
    elements.openCameraButton
      ?.addEventListener(
        "click",
        () => {
          elements.cameraInput
            ?.click();
        }
      );

    elements.cameraInput
      ?.addEventListener(
        "change",
        async (event) => {
          const [file] =
            event.target.files
            || [];

          if (
            !file
          ) {
            return;
          }

          showMessage(
            "Menyiapkan dan mengompresi "
            + "foto kamera...",
            "warning"
          );

          if (
            elements.openCameraButton
          ) {
            elements.openCameraButton.disabled =
              true;
          }

          try {
            const optimizedFile =
              await optimizeCameraImage(
                file
              );

            const fileSelected =
              selectFile(
                optimizedFile,
                "camera"
              );

            if (
              fileSelected
            ) {
              showMessage(
                "Foto kamera berhasil "
                + "dioptimalkan menjadi "
                + `${
                  formatFileSize(
                    optimizedFile.size
                  )
                }.`,
                "success"
              );
            }
          } catch (error) {
            console.error(
              "[CAMERA OPTIMIZATION ERROR]",
              error
            );

            showMessage(
              error.message
              || (
                "Foto kamera gagal "
                + "dipersiapkan."
              ),
              "error"
            );
          } finally {
            event.target.value =
              "";

            updateActionButtons();
          }
        }
      );
  }


  /*
  |--------------------------------------------------------------------------
  | EVENT FORM
  |--------------------------------------------------------------------------
  */

  function bindFormActions() {
    elements.predictionForm
      ?.addEventListener(
        "submit",
        (event) => {
          event.preventDefault();

          submitPrediction();
        }
      );

    elements.resetButton
      ?.addEventListener(
        "click",
        () => {
          clearSelectedFile();

          activateSource(
            "manual"
          );

          if (
            isServiceReady
          ) {
            showReadyStatus();
          } else {
            setSystemStatus(
              "Layanan tidak tersedia",
              "error"
            );
          }
        }
      );

    elements.refreshEspGalleryButton
      ?.addEventListener(
        "click",
        loadEspGallery
      );
  }


  /*
  |--------------------------------------------------------------------------
  | INISIALISASI HALAMAN
  |--------------------------------------------------------------------------
  */

  function initialize() {
    bindSourceTabs();
    bindManualUpload();
    bindCamera();
    bindFormActions();

    activateSource(
      "manual"
    );

    clearResult();
    hideMessage();
    updateActionButtons();

    setSystemStatus(
      "Memeriksa layanan",
      "checking"
    );

    checkSystemHealth({
      force:
        true,
    });
  }


  /*
  |--------------------------------------------------------------------------
  | PEMERIKSAAN SAAT TAB AKTIF KEMBALI
  |--------------------------------------------------------------------------
  */

  window.addEventListener(
    "focus",
    () => {
      if (
        !isPredicting
      ) {
        checkSystemHealth();
      }
    }
  );


  /*
  |--------------------------------------------------------------------------
  | PEMBERSIHAN OBJECT URL
  |--------------------------------------------------------------------------
  */

  window.addEventListener(
    "beforeunload",
    () => {
      revokePreviewObjectUrl();
    }
  );


  /*
  |--------------------------------------------------------------------------
  | MULAI APLIKASI
  |--------------------------------------------------------------------------
  */

  if (
    document.readyState
    === "loading"
  ) {
    document.addEventListener(
      "DOMContentLoaded",
      initialize
    );
  } else {
    initialize();
  }
})();