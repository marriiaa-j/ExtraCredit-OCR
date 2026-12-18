/*
  TextLens application logic
  --------------------------
  This file connects the page controls to Tesseract.js. The main workflow is:

  1. The user selects an image.
  2. JavaScript previews the image and enables the Extract button.
  3. Tesseract.js analyzes the image in the browser.
  4. The recognized text is placed into the editable textarea.
  5. The user can copy the result to the clipboard.
*/

// Store references to the HTML elements used by the application.
const imageInput = document.querySelector("#image-input");
const uploadZone = document.querySelector("#upload-zone");
const previewArea = document.querySelector("#preview-area");
const imagePreview = document.querySelector("#image-preview");
const fileName = document.querySelector("#file-name");
const removeButton = document.querySelector("#remove-button");
const languageSelect = document.querySelector("#language-select");
const extractButton = document.querySelector("#extract-button");
const copyButton = document.querySelector("#copy-button");
const resultText = document.querySelector("#result-text");
const characterCount = document.querySelector("#character-count");
const statusBox = document.querySelector("#status-box");
const progressWrapper = document.querySelector("#progress-wrapper");
const progressBar = document.querySelector("#progress-bar");
const progressText = document.querySelector("#progress-text");

// Keep the selected File object so the OCR function can use it later.
let selectedFile = null;

/**
 * Updates the message below the controls.
 * Adding a class lets CSS show error and success messages in different colors.
 */
function setStatus(message, type = "") {
  statusBox.textContent = message;
  statusBox.className = `status-box ${type}`.trim();
}

/**
 * Updates both the visual progress bar and its text alternative.
 * Tesseract reports progress as a decimal between 0 and 1, so it is converted
 * into a whole-number percentage for the interface.
 */
function updateProgress(progress) {
  const percentage = Math.round(progress * 100);
  progressBar.style.width = `${percentage}%`;
  progressText.textContent = `${percentage}%`;
}

/**
 * Displays the chosen image before OCR begins.
 * URL.createObjectURL creates a temporary browser URL for the local file;
 * the image does not have to be uploaded to a server for this preview.
 */
function showImagePreview(file) {
  selectedFile = file;
  imagePreview.src = URL.createObjectURL(file);
  imagePreview.alt = `Preview of ${file.name}`;
  fileName.textContent = file.name;
  previewArea.hidden = false;
  extractButton.disabled = false;
  setStatus("Image ready. Click Extract text to begin.");
}

/**
 * Clears the current image and returns the interface to its starting state.
 */
function removeImage() {
  // Release the temporary preview URL when it is no longer needed.
  if (imagePreview.src.startsWith("blob:")) {
    URL.revokeObjectURL(imagePreview.src);
  }

  selectedFile = null;
  imageInput.value = "";
  imagePreview.removeAttribute("src");
  previewArea.hidden = true;
  extractButton.disabled = true;
  progressWrapper.hidden = true;
  updateProgress(0);
  setStatus("Upload an image to begin.");
}

/**
 * Validates the selected file before showing it.
 * The browser's accept attribute helps, but JavaScript validation is still
 * important because file-type filters are not a security boundary.
 */
function handleFileSelection(file) {
  if (!file) return;

  const maximumSize = 10 * 1024 * 1024; // 10 megabytes, expressed in bytes.

  if (!file.type.startsWith("image/")) {
    setStatus("Please choose an image file.", "error");
    return;
  }

  if (file.size > maximumSize) {
    setStatus("That image is larger than 10 MB. Please choose a smaller file.", "error");
    return;
  }

  showImagePreview(file);
}

/**
 * Runs optical character recognition with Tesseract.js.
 *
 * Tesseract.recognize returns a Promise because OCR is an asynchronous task.
 * The logger callback receives status updates such as "loading language"
 * and "recognizing text" while the worker is processing the image.
 */
async function extractText() {
  if (!selectedFile) return;

  extractButton.disabled = true;
  copyButton.disabled = true;
  progressWrapper.hidden = false;
  updateProgress(0);
  setStatus("Preparing the OCR engine...");

  try {
    const language = languageSelect.value;

    // Tesseract is exposed globally by the CDN script in index.html.
    const result = await Tesseract.recognize(selectedFile, language, {
      logger: (message) => {
        // Tesseract's progress value is available during the recognition steps.
        if (typeof message.progress === "number") {
          updateProgress(message.progress);
        }

        if (message.status) {
          // Convert a technical status such as "recognizing text" into a
          // readable message while the user waits.
          const readableStatus = message.status.charAt(0).toUpperCase() + message.status.slice(1);
          setStatus(`${readableStatus}...`);
        }
      },
    });

    // result.data.text contains the text recognized from the image.
    resultText.value = result.data.text.trim();
    updateCharacterCount();
    copyButton.disabled = resultText.value.length === 0;
    setStatus("Text extraction complete.", "success");
  } catch (error) {
    // Log the technical error for debugging, but show a friendlier message in
    // the interface so users are not confronted with an unreadable stack trace.
    console.error("OCR error:", error);
    setStatus("The text could not be extracted. Try a clearer image.", "error");
  } finally {
    extractButton.disabled = false;
  }
}

/**
 * Copies the textarea contents to the clipboard.
 * Clipboard access normally requires the page to be served from a secure
 * context such as HTTPS or localhost.
 */
async function copyText() {
  if (!resultText.value) return;

  try {
    await navigator.clipboard.writeText(resultText.value);
    copyButton.textContent = "Copied!";
    setStatus("Recognized text copied to your clipboard.", "success");

    // Restore the original button label after a short confirmation.
    window.setTimeout(() => {
      copyButton.textContent = "Copy text";
    }, 1600);
  } catch (error) {
    console.error("Clipboard error:", error);
    setStatus("Copying was blocked. Select the text and copy it manually.", "error");
  }
}

/** Updates the small character count below the textarea. */
function updateCharacterCount() {
  const count = resultText.value.length;
  characterCount.textContent = `${count} character${count === 1 ? "" : "s"}`;
}

// Listen for a normal file-picker selection.
imageInput.addEventListener("change", (event) => {
  handleFileSelection(event.target.files[0]);
});

// These drag-and-drop handlers make the upload area more convenient on desktop.
uploadZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  uploadZone.classList.add("is-dragging");
});

uploadZone.addEventListener("dragleave", () => {
  uploadZone.classList.remove("is-dragging");
});

uploadZone.addEventListener("drop", (event) => {
  event.preventDefault();
  uploadZone.classList.remove("is-dragging");
  handleFileSelection(event.dataTransfer.files[0]);
});

removeButton.addEventListener("click", removeImage);
extractButton.addEventListener("click", extractText);
copyButton.addEventListener("click", copyText);
resultText.addEventListener("input", updateCharacterCount);
