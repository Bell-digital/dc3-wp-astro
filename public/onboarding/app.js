/*
 * EMAIL SUBMISSION SETUP GUIDE
 * ==========================
 *
 * This form is configured to send email submissions to support@dc3control.com
 *
 * CURRENT STATUS: Live (sends via WordPress REST API + SendGrid)
 *
 */

// State management - using in-memory storage (no localStorage due to sandbox restrictions)
let submittedEntries = [];
let html5QrCode = null;
let customTankTypes = []; // Store custom tank types in memory
let isManualOverride = false; // Track manual override state

// Initialize the application
function init() {
  // Set today's date
  setTodaysDate();

  // Setup event listeners
  setupEventListeners();

  // Initialize tank type datalist
  updateTankTypeDatalist();

  // Set initial state for total tank height
  updateCalculationStatus();
}

// Set today's date in the date field
function setTodaysDate() {
  const dateInput = document.getElementById('date');
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  dateInput.value = `${year}-${month}-${day}`;
}

// Setup all event listeners
function setupEventListeners() {
  // Form submission
  const form = document.getElementById('onboardingForm');
  form.addEventListener('submit', handleFormSubmit);

  // Clear form button
  const clearBtn = document.getElementById('clearBtn');
  clearBtn.addEventListener('click', handleClearForm);

  // Barcode scanner button
  const scanBtn = document.getElementById('scanBarcodeBtn');
  scanBtn.addEventListener('click', openBarcodeScanner);

  // Modal close buttons
  const closeScannerBtn = document.getElementById('closeScannerBtn');
  const cancelScanBtn = document.getElementById('cancelScanBtn');
  closeScannerBtn.addEventListener('click', closeBarcodeScanner);
  cancelScanBtn.addEventListener('click', closeBarcodeScanner);

  // Success message buttons
  const submitAnotherBtn = document.getElementById('submitAnotherBtn');
  const viewEntriesBtn = document.getElementById('viewEntriesBtn');
  submitAnotherBtn.addEventListener('click', handleSubmitAnother);
  viewEntriesBtn.addEventListener('click', showEntriesList);

  // Back to form button
  const backToFormBtn = document.getElementById('backToFormBtn');
  backToFormBtn.addEventListener('click', showForm);

  // Manual override checkbox
  const manualOverrideCheckbox = document.getElementById('manualOverride');
  manualOverrideCheckbox.addEventListener('change', handleManualOverrideToggle);

  // Ullage and Chemical Level inputs for auto-calculation
  const ullageInput = document.getElementById('ullage');
  const chemicalLevelInput = document.getElementById('chemicalLevel');
  ullageInput.addEventListener('input', handleCalculationInputChange);
  chemicalLevelInput.addEventListener('input', handleCalculationInputChange);

  // Tank type management
  const manageTankTypesBtn = document.getElementById('manageTankTypesBtn');
  manageTankTypesBtn.addEventListener('click', openTankTypeModal);

  const closeTankTypeModalBtn = document.getElementById('closeTankTypeModalBtn');
  const closeTankTypeBtn = document.getElementById('closeTankTypeBtn');
  closeTankTypeModalBtn.addEventListener('click', closeTankTypeModal);
  closeTankTypeBtn.addEventListener('click', closeTankTypeModal);

  const addTankTypeBtn = document.getElementById('addTankTypeBtn');
  addTankTypeBtn.addEventListener('click', addCustomTankType);

  // Tank type dropdown button
  const tankTypeDropdownBtn = document.getElementById('tankTypeDropdownBtn');
  tankTypeDropdownBtn.addEventListener('click', showTankTypeOptions);

  // Real-time validation
  const submittedByInput = document.getElementById('submittedBy');
  const systemTypeInput = document.getElementById('systemType');
  const customerNameInput = document.getElementById('customerName');
  const serialNumberInput = document.getElementById('serialNumber');
  submittedByInput.addEventListener('blur', () => validateField('submittedBy'));
  systemTypeInput.addEventListener('change', () => validateField('systemType'));
  customerNameInput.addEventListener('blur', () => validateField('customerName'));
  serialNumberInput.addEventListener('blur', () => validateField('serialNumber'));
}

// Handle form submission
function handleFormSubmit(e) {
  e.preventDefault();

  // Validate form
  if (!validateForm()) {
    return;
  }

  // Collect form data
  const formData = collectFormData();

  // Send email
  sendFormEmail(formData);
}

// Send form data via email
async function sendFormEmail(formData) {
  const submitBtn = document.getElementById('submitBtn');
  const originalText = submitBtn.innerHTML;

  // Show loading state
  submitBtn.disabled = true;
  submitBtn.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="animation: spin 1s linear infinite;">
      <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
      <path d="M12 2a10 10 0 0 1 10 10" stroke-opacity="0.75"></path>
    </svg>
    <span style="margin-left: 8px;">Sending...</span>
  `;

  try {
    // Format email content
    const emailContent = formatEmailContent(formData);

    // Send to WordPress REST API endpoint
    await sendToBackend(formData, emailContent);

    // Add to submitted entries
    submittedEntries.push({
      ...formData,
      timestamp: new Date().toISOString(),
      entryNumber: submittedEntries.length + 1,
      emailSent: true
    });

    // Update counter
    updateCounter();

    // Show success message
    showSuccessMessage(true);

  } catch (error) {
    // Show error message
    showErrorMessage(error.message);
  } finally {
    // Reset button
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalText;
  }
}

// Format email content
function formatEmailContent(formData) {
  const date = new Date(formData.date + 'T00:00:00');
  const formattedDate = date.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const submissionDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' });

  const subject = `IoT Device Onboarding Form Submission - ${submissionDate} ${formData.systemType}`;

  const body = `
---
IOT DEVICE ONBOARDING FORM SUBMISSION

SUBMITTED BY:
Name: ${formData.submittedBy}
Phone: ${formData.submitterPhone || 'N/A'}
Email: ${formData.submitterEmail || 'N/A'}

Date: ${formattedDate}
System Type: ${formData.systemType}
Customer Name: ${formData.customerName}
Area: ${formData.area || 'N/A'}
Location: ${formData.location || 'N/A'}

CHEMICAL INFORMATION:
Chemical Type: ${formData.chemicalType || 'N/A'}
Chemical Name: ${formData.chemicalName || 'N/A'}
Chemical Solubility: ${formData.chemicalSolubility || 'N/A'}

DEVICE INFORMATION:
Serial Number/Modem ID: ${formData.serialNumber}
Tank Type: ${formData.tankType || 'N/A'}
Tank Volume: ${formData.tankVolume || 'N/A'}

TANK MEASUREMENTS:
Target Rate: ${formData.targetRate || 'N/A'}
Ullage: ${formData.ullage || 'N/A'}
Chemical Level: ${formData.chemicalLevel || 'N/A'}
Total Tank Height: ${formData.totalTankHeight || 'N/A'}
(Manual Override: ${formData.totalTankHeightManualOverride ? 'Yes' : 'No'})

---

Submission ID: ${Date.now()}
Timestamp: ${new Date().toISOString()}
  `;

  return {
    to: 'support@dc3control.com',
    subject: subject,
    body: body,
    formData: formData
  };
}

// Send form data to WordPress REST API endpoint
async function sendToBackend(formData, emailContent) {
  const ENDPOINT = '/api/onboarding'; // was the WordPress REST route /wp-json/dc3/v1/onboarding
  const payload = Object.assign({}, formData, {
    website: '',
    _subject: emailContent.subject,
    _body: emailContent.body
  });
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (networkError) {
    throw new Error('Network error. Please check your connection and try again.');
  }
  let data = {};
  try { data = await response.json(); } catch (parseError) {}
  if (!response.ok || !data.success) {
    const message = (data && data.error) ? data.error : 'Failed to send submission. Please try again.';
    throw new Error(message);
  }
  return data;
}

// Validate entire form
function validateForm() {
  let isValid = true;

  // Validate submitted by
  if (!validateField('submittedBy')) {
    isValid = false;
  }

  // Validate system type
  if (!validateField('systemType')) {
    isValid = false;
  }

  // Validate customer name
  if (!validateField('customerName')) {
    isValid = false;
  }

  // Validate serial number
  if (!validateField('serialNumber')) {
    isValid = false;
  }

  return isValid;
}

// Validate individual field
function validateField(fieldId) {
  const field = document.getElementById(fieldId);
  const errorElement = document.getElementById(`${fieldId}Error`);

  if (!field.value.trim()) {
    errorElement.textContent = 'This field is required';
    field.style.borderColor = 'var(--color-error)';
    return false;
  }

  // Special validation for system type dropdown
  if (fieldId === 'systemType' && field.value === '') {
    errorElement.textContent = 'Please select a system type';
    field.style.borderColor = 'var(--color-error)';
    return false;
  }

  errorElement.textContent = '';
  field.style.borderColor = '';
  return true;
}

// Collect form data
function collectFormData() {
  return {
    submittedBy: document.getElementById('submittedBy').value,
    submitterPhone: document.getElementById('submitterPhone').value,
    submitterEmail: document.getElementById('submitterEmail').value,
    date: document.getElementById('date').value,
    systemType: document.getElementById('systemType').value,
    customerName: document.getElementById('customerName').value,
    area: document.getElementById('area').value,
    location: document.getElementById('location').value,
    chemicalType: document.getElementById('chemicalType').value,
    chemicalName: document.getElementById('chemicalName').value,
    chemicalSolubility: document.getElementById('chemicalSolubility').value,
    serialNumber: document.getElementById('serialNumber').value,
    tankType: document.getElementById('tankTypeInput').value,
    tankVolume: document.getElementById('tankVolume').value,
    targetRate: document.getElementById('targetRate').value,
    ullage: document.getElementById('ullage').value,
    chemicalLevel: document.getElementById('chemicalLevel').value,
    totalTankHeight: document.getElementById('totalTankHeight').value,
    totalTankHeightManualOverride: isManualOverride
  };
}

// Clear form
function handleClearForm() {
  const form = document.getElementById('onboardingForm');
  form.reset();

  // Reset date to today
  setTodaysDate();

  // Clear error messages
  document.getElementById('submittedByError').textContent = '';
  document.getElementById('systemTypeError').textContent = '';
  document.getElementById('customerNameError').textContent = '';
  document.getElementById('serialNumberError').textContent = '';

  // Reset border colors
  document.getElementById('submittedBy').style.borderColor = '';
  document.getElementById('systemType').style.borderColor = '';
  document.getElementById('customerName').style.borderColor = '';
  document.getElementById('serialNumber').style.borderColor = '';

  // Reset manual override
  isManualOverride = false;
  document.getElementById('manualOverride').checked = false;
  document.getElementById('totalTankHeight').value = '';
  updateCalculationStatus();
}

// Show success message
function showSuccessMessage(emailSent = false) {
  const form = document.getElementById('onboardingForm');
  const successMessage = document.getElementById('successMessage');
  const successText = document.getElementById('successText');

  // Update success message based on email status
  if (emailSent) {
    successText.innerHTML = 'Your device onboarding entry has been recorded and an email confirmation has been sent to <strong>support@dc3control.com</strong>.';
  } else {
    successText.innerHTML = 'Your device onboarding entry has been recorded.';
  }

  form.classList.add('hidden');
  successMessage.classList.remove('hidden');
}

// Show error message
function showErrorMessage(message) {
  // Create error notification
  const errorDiv = document.createElement('div');
  errorDiv.className = 'error-notification';
  errorDiv.innerHTML = `
    <div class="error-notification-content">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="10"></circle>
        <line x1="12" y1="8" x2="12" y2="12"></line>
        <line x1="12" y1="16" x2="12.01" y2="16"></line>
      </svg>
      <div class="error-notification-text">
        <strong>Submission Failed</strong>
        <p>${message}</p>
      </div>
      <button type="button" class="btn-close-notification" onclick="this.parentElement.parentElement.remove()">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>
  `;

  // Add to page
  document.body.appendChild(errorDiv);

  // Auto-remove after 8 seconds
  setTimeout(() => {
    if (errorDiv.parentElement) {
      errorDiv.remove();
    }
  }, 8000);
}

// Handle submit another entry
function handleSubmitAnother() {
  const form = document.getElementById('onboardingForm');
  const successMessage = document.getElementById('successMessage');

  // Clear form
  handleClearForm();

  // Show form, hide success message
  successMessage.classList.add('hidden');
  form.classList.remove('hidden');
}

// Show entries list
function showEntriesList() {
  const successMessage = document.getElementById('successMessage');
  const entriesList = document.getElementById('entriesList');

  // Hide success message
  successMessage.classList.add('hidden');

  // Render entries
  renderEntries();

  // Show entries list
  entriesList.classList.remove('hidden');
}

// Show form
function showForm() {
  const form = document.getElementById('onboardingForm');
  const entriesList = document.getElementById('entriesList');

  // Clear form
  handleClearForm();

  // Hide entries list
  entriesList.classList.add('hidden');

  // Show form
  form.classList.remove('hidden');
}

// Render entries list
function renderEntries() {
  const container = document.getElementById('entriesContainer');

  if (submittedEntries.length === 0) {
    container.innerHTML = '<p style="text-align: center; color: var(--color-text-secondary);">No entries submitted yet.</p>';
    return;
  }

  // Reverse to show newest first
  const sortedEntries = [...submittedEntries].reverse();

  container.innerHTML = sortedEntries.map(entry => `
    <div class="entry-card">
      <div class="entry-header">
        <span class="entry-number">Entry #${entry.entryNumber}</span>
        <span class="entry-date">${formatDateTime(entry.timestamp)}</span>
      </div>
      <div class="entry-details">
        <div class="entry-field">
          <span class="entry-field-label">Date</span>
          <span class="entry-field-value">${formatDate(entry.date)}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Customer Name</span>
          <span class="entry-field-value">${entry.customerName}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Area</span>
          <span class="entry-field-value">${entry.area || ''}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Location</span>
          <span class="entry-field-value">${entry.location || ''}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Chemical Type</span>
          <span class="entry-field-value">${entry.chemicalType || ''}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Chemical Name</span>
          <span class="entry-field-value">${entry.chemicalName || ''}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Chemical Solubility</span>
          <span class="entry-field-value">${entry.chemicalSolubility || ''}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Serial Number</span>
          <span class="entry-field-value">${entry.serialNumber}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Tank Type</span>
          <span class="entry-field-value">${entry.tankType || ''}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Target Rate</span>
          <span class="entry-field-value">${entry.targetRate || ''}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Ullage</span>
          <span class="entry-field-value">${entry.ullage || ''}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Chemical Level</span>
          <span class="entry-field-value">${entry.chemicalLevel || ''}</span>
        </div>
        <div class="entry-field">
          <span class="entry-field-label">Total Tank Height (in)</span>
          <span class="entry-field-value">${entry.totalTankHeight || ''} ${entry.totalTankHeightManualOverride ? '(Manual)' : '(Auto)'}</span>
        </div>
      </div>
    </div>
  `).join('');
}

// Update submission counter
function updateCounter() {
  const counterValue = document.getElementById('counterValue');
  counterValue.textContent = submittedEntries.length;
}

// Format date for display
function formatDate(dateString) {
  if (!dateString) return '-';
  const date = new Date(dateString + 'T00:00:00');
  const options = { year: 'numeric', month: '2-digit', day: '2-digit' };
  return date.toLocaleDateString('en-US', options);
}

// Format date and time
function formatDateTime(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  const dateOptions = { year: 'numeric', month: '2-digit', day: '2-digit' };
  const timeOptions = { hour: '2-digit', minute: '2-digit' };
  return `${date.toLocaleDateString('en-US', dateOptions)} ${date.toLocaleTimeString('en-US', timeOptions)}`;
}

// Open barcode scanner
function openBarcodeScanner() {
  const modal = document.getElementById('scannerModal');
  const statusElement = document.getElementById('scannerStatus');

  modal.classList.remove('hidden');
  statusElement.textContent = '';
  statusElement.className = 'scanner-status';

  // Initialize scanner
  initializeScanner();
}

// Close barcode scanner
function closeBarcodeScanner() {
  const modal = document.getElementById('scannerModal');

  // Stop scanner if running
  if (html5QrCode && html5QrCode.isScanning) {
    html5QrCode.stop().then(() => {
      html5QrCode = null;
    }).catch(() => {
      html5QrCode = null;
    });
  }

  modal.classList.add('hidden');
}

// Initialize barcode scanner
function initializeScanner() {
  const statusElement = document.getElementById('scannerStatus');

  // Create scanner instance
  html5QrCode = new Html5Qrcode("qrReader");

  const config = {
    fps: 10,
    qrbox: { width: 250, height: 250 },
    aspectRatio: 1.0
  };

  // Start scanning
  html5QrCode.start(
    { facingMode: "environment" },
    config,
    onScanSuccess,
    onScanError
  ).catch(err => {
    console.error('Scanner start error:', err);
    statusElement.textContent = 'Camera access denied or not available. Please enter the serial number manually.';
    statusElement.classList.add('error');
  });
}

// Handle successful scan
function onScanSuccess(decodedText) {
  const statusElement = document.getElementById('scannerStatus');
  const serialNumberInput = document.getElementById('serialNumber');

  // Populate the field
  serialNumberInput.value = decodedText;

  // Show success message
  statusElement.textContent = `Barcode scanned successfully: ${decodedText}`;
  statusElement.classList.add('success');

  // Close scanner after a short delay
  setTimeout(() => {
    closeBarcodeScanner();
  }, 1500);
}

// Handle scan error (mostly just noise, so we don't show these)
function onScanError(errorMessage) {
  // Only log errors, don't display them as they're very frequent during scanning
  // console.log('Scan error:', errorMessage);
}

// Handle manual override toggle
function handleManualOverrideToggle(e) {
  const isChecked = e.target.checked;
  const totalTankHeightInput = document.getElementById('totalTankHeight');

  if (!isChecked && isManualOverride) {
    // Switching from manual to auto - ask for confirmation
    if (totalTankHeightInput.value && confirm('Switch back to auto-calculation? This will replace your manual entry.')) {
      isManualOverride = false;
      calculateTotalTankHeight();
      updateCalculationStatus();
    } else {
      // User cancelled, keep checkbox checked
      e.target.checked = true;
      return;
    }
  } else if (isChecked) {
    // Switching to manual mode
    isManualOverride = true;
    totalTankHeightInput.readOnly = false;
    totalTankHeightInput.classList.remove('auto-calculated');
    totalTankHeightInput.classList.add('manual-entry');
    updateCalculationStatus();
    totalTankHeightInput.focus();
  }
}

// Handle calculation input changes
function handleCalculationInputChange() {
  if (!isManualOverride) {
    calculateTotalTankHeight();
  }
}

// Calculate total tank height
function calculateTotalTankHeight() {
  const ullageInput = document.getElementById('ullage');
  const chemicalLevelInput = document.getElementById('chemicalLevel');
  const totalTankHeightInput = document.getElementById('totalTankHeight');

  const ullage = parseFloat(ullageInput.value);
  const chemicalLevel = parseFloat(chemicalLevelInput.value);

  // Only calculate if both values are valid numbers
  if (!isNaN(ullage) && !isNaN(chemicalLevel)) {
    const total = ullage + chemicalLevel;
    totalTankHeightInput.value = total.toFixed(2);
  } else if (!ullageInput.value && !chemicalLevelInput.value) {
    // Clear if both are empty
    totalTankHeightInput.value = '';
  }
}

// Update calculation status display
function updateCalculationStatus() {
  const statusIcon = document.getElementById('statusIcon');
  const statusText = document.getElementById('statusText');
  const totalTankHeightInput = document.getElementById('totalTankHeight');
  const tankHeightHint = document.getElementById('tankHeightHint');

  if (isManualOverride) {
    statusIcon.textContent = '✏️'; // Edit icon
    statusText.textContent = 'Manual';
    totalTankHeightInput.readOnly = false;
    totalTankHeightInput.classList.remove('auto-calculated');
    totalTankHeightInput.classList.add('manual-entry');
    tankHeightHint.textContent = 'Manual entry - auto-calculation disabled';
  } else {
    statusIcon.textContent = '🧮'; // Calculator icon
    statusText.textContent = 'Auto-calculated';
    totalTankHeightInput.readOnly = true;
    totalTankHeightInput.classList.add('auto-calculated');
    totalTankHeightInput.classList.remove('manual-entry');
    tankHeightHint.textContent = 'Auto-calculated as Ullage + Chemical Level';
  }
}

// Tank Type Management Functions
function getPredefinedTankTypes() {
  return [
    'Horiz. UNK 335 Gal. 44 inch tall',
    'Horiz. UNK 135 Gal. 30 inch tall',
    'Horiz. UNK 330 Gal. 38 inch tall',
    'Horiz. UNK 220 Gal. 37 inch tall',
    'Horiz. UNK 65 Gal. 21 inch tall',
    'Horiz. UNK 540 Gal. 47 inch tall',
    'Vert. UNK 120 Gal. 46 inch tall',
    'Vert. UNK 120 Gal. 55 inch tall',
    'Vert. UNK 205 Gal. 65 inch tall',
    'Vert. UNK 295 Gal. 42 inch tall',
    'Vert. UNK 540 Gal. 70 inch tall',
    'Vert. Sherman 550 Gal. 64 inch tall',
    'Vert. Enduraplast 1100 Gal. 104 inch tall',
    'X3 Enduraplast Vert 1100 Gal. 104 inch tall',
    'X2 Enduraplast Vert 1100 Gal. 104 inch tall',
    'Horiz. Sherman 220 Gal. 34 inch tall',
    'Vert. UNK 65 Gal. 39 inch tall',
    'X2 Sherman Vert 550 Gal. 64 inch tall',
    'Vert. Sherman 1000 Gal. 75 inch tall',
    'X2 Sherman Vert 1000 Gal. 75 inch tall',
    'Square IBC 275 Gal. 38 inch tall',
    'Vert. Sherman 300 Gal. 54.5 inch tall',
    'Square Hoover SS 550 Gal. 66 inch tall',
    'Square Hoover SS 135 Gal. 16 inch tall',
    'Tube 3897 mL 36 inch tall',
    'Horiz. Sherman 550 Gal. 49 inch tall',
    'Horiz. Alpha 335 Gal. 40 inch tall',
    'Horiz. Norwesco 750 Gal. 45 inch tall',
    'Vert. Enduraplast 550 Gal. 52 inch tall',
    'Horiz. CrossroadsElip 1025 Gal. 47 inch tall',
    'X2 Horiz. 540 Gal. 47 inch tall',
    'X2 Horiz. 330 Gal. 38 inch tall',
    'X2 Vert. Sherman 550 Gal. 64 inch tall',
    'X2 Vert. 40 Gal. 70 inch tall',
    'Square SeniorPortafeedSS 410 Gal. 44 inch tall',
    'Vert. Sherman 230 Gal. 44 inch tall',
    'Horiz. Sherman 330 Gal. 37 inch tall',
    'Vert. 330 Gal IBC',
    'Vert. Norwesco H Poly 5k Gal',
    'Vert. UNK 500 Gal. 46 inch tall',
    'Horiz. Synder 225 Gal. 37 inch tall',
    'Horiz. Synder 125 Gal. 31 inch tall',
    'Horiz. Synder 325 Gal. 43 inch tall',
    'Vert. Cube 500 Gal. 38 inch tall',
    'Vert. Cube 75 Gal. 20.5 inch tall',
    'Vert. Hoover ISO 6340 Gal. 90 inch tall',
    'Vert. Ace Rotomold 3000 Gal.',
    'Vert. Hoover SS IBC 350 Gal. 40 inch tall',
    'X2 Horiz. 335 Gal. 44 inch tall',
    'Vert. 10k Gal. 156 inch tall',
    'Horiz. HGTU240 6000 Gal',
    'Vert. Ace Rotomold 300 Gal. 42x55',
    'Horiz. Chemplas 225 Gal',
    'Horiz. UNK 120 Gal',
    'Vert. WTX Drum 130 Gal',
    'Vert. WTX Drum 300 Gal',
    'Vert. WTX Drum 75Gal',
    'Vert. Chemplas 500 Gal 52.5 Inch Tall',
    'Vert. Norwesco 1550 Gal 65 Inch Tall',
    'Vert. Ace Rotomold 550 Gal 52x65',
    'Vert. Chemplas 210 Gal. 48 inch tall',
    'Horiz. UNK 135 Gallon 32 Inch Tall',
    'Horiz. UNK 220 Gallon 35 Inch Tall',
    'Horiz. UNK 330 Gallon 38.5 Inch Tall',
    'Vert. Chemplas 300 Gal. 55 inch tall',
    'Horiz. Chemplas 340 Gal. 47 inch tall',
    'Vert. Chemplas 130 Gal. 55 inch tall',
    'Vert. Black Sheep 120 Gallon 49 Inch Tall',
    'Horiz. UNK 225 Gallon 40 Inch Tall',
    'Horiz. Crossroads 350 Gallon 38 Inch Tall',
    'Horiz. EliteTank 330 Gallon 48.5 Inch Tall',
    'Vert. Ace RotoMold 130 Gal. 46 Inch',
    'Horiz. UNK 225 Gallon 39 Inch Tall',
    'Horiz. Reed 330 Gal. 38.5 Inch Tall',
    'Vert. Sirius 500 Gal. 48.5 Inch',
    'Vert. Sirius 1000 Gal. 73.25 Inch',
    'Vert. Tank Works 550 Gal. 54 Inch Tall',
    'Vert. Ace RotoMold 210 Gal. 49 Inch Tall',
    'Vert. Poly 55 Gal. 35 Inch Tall',
    'Vert. Chemplas 130 Gal. 43 inch tall',
    'Vert. Aca RotaMold 2,500 Gal. 96 inch tall',
    'Horiz. TankWork 135 Gal. 35 inch tall',
    'Vert. Black Sheep 150 Gal. 53.5 inch tall',
    'Vert. 1000 Gal AceRM 64x81',
    'Vert. Ace RotoMold 3k Gal. 120 inch tall',
    'Vert. Norwesco 5000 Gal. 154 Inch Tall',
    'Vert. Norwesco 10k Gal. 157 inch tall',
    'Horiz. Sherman 135 Gal. 31.75 inch tall',
    'Vert. Sherman 130 Gal. 52 inch tall',
    'Horiz. TankWorks 130 Gal. 33 Inch Tall',
    'Vert. UNK 1300 Gal. 50 inch tall',
    'Vert. Ace Roto Mold 2,000 Gal. 84 inch tall',
    'Vert. Tamco 55 Gal. 36 Inch Tall',
    'Horiz. Norwesco 120 Gal. 32 Inch Tall',
    'Horiz. Norwesco Sump 300 Gal. 38 Inch Tall',
    'Vert. TankWorks 1000 Gal. 90 Inch',
    'Vert. Hoover IBC 793 Gal 77 Inch Tall',
    'Vert. Norwesco 6k Gal. 182 Inch Tall',
    'X2 - Vert. Hoover IBC 793 Gal 77 Inch Tall',
    'Square Sherman 330 IBC 61.7 Inch Tall',
    'Vert. TankWorks 300 Gal. 5.99 GPI',
    'X2 - Vert. Tank Works 550 Gal 54 Inch tall',
    'Vert. Ace RotoMold 6250 Gal. 194 Inch Tall',
    'X2 - Vert. Sherman 330 Gal 54.5 Inch tall',
    'Horiz. UNK 1300 Gal. 68 Inch Tall',
    'Horiz. HLT 560 Gal. 48 Inch Tall',
    'X4 Horiz. HLT 560 Gal. 48 Inch Tall',
    'X2 Vert. 2500 Gal. 96 Inch Tall',
    'X2 Vert. TankWorks 550 Gal. 54 Inch Tall',
    'Vert. PolyProcessing 2600 Gal 104 Inch',
    'Vert 21k Gal 240 Inch Tall',
    'Vert. Unknown 280 Gal. 48.75 Inch Tall',
    'Vert. Unknown 240 Gal. 46 Inch Tall',
    'Vert. Insulated_BC_Mine 10k Gal. 120 Inch Dia',
    'Vert. Norwesco_Reed_5k Gal. 102D_152H_Inches',
    'Vert. AceRM_ChemTainer_2kGal 64D_149H_Inches',
    'X2 - Horiz. Sherman 550 Gal 49 Inch tall',
    'Vert. B-Line 250 Gal. 57 Inch',
    'Vert. Norwesco 1500 Gal. 113 Inch Tall',
    'Elliptical Norwesco 1000 Gal. 49 Inch Tall',
    'X2 Elliptical Norwesco 1000 Gal. 49 Inch Tall',
    'Vert. Sherman 75 Gal. 44 Inch',
    'Vert. Assmann 1000 Gal. 78 Inch Tall',
    'Horiz. UNK 500G_T_MRK Gal. 48 Inch Tall',
    'Vert. PolyPro 6650 Gal. 168 Inch Tall',
    'Vert. PolyPro 6650 Gal. 168 Inch Tall (Alt)',
    'Vert. 70 Gal. 42 Inch Tall',
    'X3 Horiz. RAW 515HLT Gal. 48 Inch Tall',
    'Horiz. TankWorks 335 Gal. 45 Inch Tall',
    'Horiz. RAW_Norwesco HLT 515 Gal. 48 Inch Tall',
    'X2 Horiz. RAW_Norwesco 515 HLT Gal. 48 Inch Tall',
    'X2 Vert AceRM 6250G 194 Inch Tall',
    'Vert. Norwesco 2500 Gal. 95D x 88H',
    'Vert. Ace RotoMold 1700 Gal. 86D x 96H',
    'X2 Horiz. Norwesco 750 Gal. 48 Inch Tall',
    'Horiz. UNKN 330 Gal. 33 Inch Tall',
    'Horiz. Cube VE 500bbl - 121H',
    'Vert. UNKN 1K GAL 16.45 GPI',
    'Vert. Cone 700 Gal.',
    'X2 Vert. Chemplas 300 Gal',
    'Vert. PolyProcessing 1400 Gal 113 Inch Tall',
    'Vert. B-Line 130 2.859 GPI',
    'Vert. 21k Gal. 192 Inch Tall 117.31 GPI',
    'Horiz. UNKN 2000 Gal 66 Inch Tall',
    'Vert. B-Line 500 7.511 GPI',
    'Vert. B-Line 200 4.406 GPI',
    'Vert. TX RotoMold 550 - 54 Inch Tall',
    'Vert. TX RotoMold 1000 - 85.6–90 Inch Tall',
    'Hoiz. 6k ISO DW EC5022 96 Inch Tall',
    'Horiz. UNKN 535 Gal. 50 In Tall',
    'Vert. 17k 70.5 GPI',
    'Vert. AceRM 1500 Gal Vert 69 In Tall 86 Dia',
    'PolyCube 6300 Gal Roll Off 82 Inch Tall',
    'Horiz. Sherman 330 Gal. V2 36.75 Inch Tall',
    'Horiz. Chemplas 130 Gal. 33 Inch Tall',
    'Vert. TX RotoMold 550 Gal. 61.25D x 54H',
    'Vert. TankWorks V2_550 Gal. 11.6 GPI 54H',
    'Square Hoover CS 350 8.73GPI',
    'Square TransCube 500 Gal 12.949GPI',
    'Square 120 gal 3.5GPI',
    'Vert. 20k Steel 117.18 GPI 194',
    'X2 Vert. Sirius 500G 48.5in',
    'Vert. Sherman 135 Gal V2 42IN',
    'X3 61 Vert. Ace Rotomold 550 Gal 52x65',
    'Horizontal Crossroads 550gal - 48 in tall',
    'Vert. Alpha 1000 GAL 78 in Tall',
    'Vert UNKN 220 42 Inch Tall',
    'Square Stainless IBC 120 Gal 42X48',
    'Square Stainless IBC 480 Gal 42X49',
    'Horiz. AceRotoMold 535 Gal. 50.5 Inch Tall',
    'Horiz. 250 Gal. 43 Inch Tall',
    'Cube Western Global 1k Gal 52 Inch Tall',
    'Cube MTT460 ThunderCreek 36 Inch Tall',
    'Cube MTT920ThunderCreek 36 Inch Tall',
    'Horiz. UNKN 150 Gal. 33.75 Inch Tall',
    'Vert. AceRoto 1500 G 115 Inch Tall',
    'X3 Sherman Vert 1000 Gal. 86 inch tall',
    'X2 Horiz. Norwesco Sump 300 Gal. 38 Inch Tall',
    'X2 Vert. UNK 500 Gal. 46 inch tall',
    'Vert Norwesco 2500 Gal 91 Inch Tall',
    'X2 Vert. TX RotoMold 1000 - 85.6–90 Inch Tall',
    'Square SeniorPortafeedSS 800 Gal. 72 inch tall',
    'Vert Snyder 46Dx51H 7.134 GPI',
    'Vert Snyder 46.9Dx49H 7.4153 GPI',
    'Vert Snyder 47.8Dx52H 7.7696 GPI',
    'X2 Vert. AceRoto 1500 G 115 Inch Tall',
    'Vert. AceRoto 2000 G 156 Inch Tall',
    'X3 Vert. AceRoto 2000 G 156 Inch Tall',
    'X2 Vert. 1000 Gal AceRM 64x81',
    'Vert. Sherman 800 Gal. 71 inch tall',
    'Vert. Peabody 320 Gal 55 inch tall',
    'X2 Vert. TankWorks 300 Gal. 5.99 GPI',
    'X4 Vert. 1000 Gal AceRM 64x81',
    'Vert. AceRoto 75 Gal 45 inch Tall',
    'Horiz. Global Tank Trailer 7201 Gal 76 inch tall',
    'Horiz. Norwesco 7 Gal Flat Bottom Utility Tank',
    'Vert. Chemplas 75 Gal 30 Inch Tall',
    'Vert. Global 500 BBL Steel 300 Inch Tall 70.14 GPI',
    'Horiz. Reed 60 Gal 24 Inch Tall',
    'Vert. Reed 220 Gal 40 Inch Tall',
    'Vert. Reed 305 Gal 49 Inch',
    'Vert. Chem-Tainer 500 Gal 65 Inch Tall',
    'Horiz. Sherman 65 Gal 24.5 Inch Tall',
    'Vert. Reed 65 Gal 42 Inch Tall',
    'Vert. Polyprocessing 5400 Gal 93 Inch Tall',
    'Vert. Polyprocessing 3000 Gal 126 Inch Tall',
    'Vert. Norwesco 6500 Gal 144 Inch Tall',
    'Vert. Steel 16800 Gal 240 Inch Tall 70 GPI',
    'X3 Vert. Ace RotoMold 6250 Gal. 194 Inch Tall',
    'Vert. Reed 130 Gal 43 Inch Tall'
  ];
}

function updateTankTypeDatalist() {
  const datalist = document.getElementById('tankTypeList');
  const predefinedTypes = getPredefinedTankTypes();

  // Clear existing options
  datalist.innerHTML = '';

  // Add predefined types
  predefinedTypes.forEach(type => {
    const option = document.createElement('option');
    option.value = type;
    datalist.appendChild(option);
  });

  // Add custom types
  customTankTypes.forEach(type => {
    const option = document.createElement('option');
    option.value = type;
    datalist.appendChild(option);
  });
}

function openTankTypeModal() {
  const modal = document.getElementById('tankTypeModal');
  modal.classList.remove('hidden');
  renderTankTypes();
}

function closeTankTypeModal() {
  const modal = document.getElementById('tankTypeModal');
  modal.classList.add('hidden');
  document.getElementById('newTankType').value = '';
}

function addCustomTankType() {
  const input = document.getElementById('newTankType');
  const newType = input.value.trim();

  if (!newType) {
    alert('Please enter a tank type name.');
    return;
  }

  // Check if it already exists
  const allPredefined = getPredefinedTankTypes();
  if (allPredefined.includes(newType) || customTankTypes.includes(newType)) {
    alert('This tank type already exists.');
    return;
  }

  // Add to custom types
  customTankTypes.push(newType);

  // Update datalist
  updateTankTypeDatalist();

  // Re-render the list
  renderTankTypes();

  // Clear input
  input.value = '';

  // Show success feedback
  alert(`Tank type "${newType}" added successfully!`);
}

function deleteCustomTankType(type) {
  if (confirm(`Delete custom tank type "${type}"?`)) {
    customTankTypes = customTankTypes.filter(t => t !== type);
    updateTankTypeDatalist();
    renderTankTypes();
  }
}

function renderTankTypes() {
  const predefinedList = document.getElementById('predefinedTypesList');
  const customList = document.getElementById('customTypesList');

  const predefinedTypes = getPredefinedTankTypes();

  // Render predefined types
  predefinedList.innerHTML = predefinedTypes.map(type => `
    <div class="type-item">
      <span class="type-item-name">${type}</span>
    </div>
  `).join('');

  // Render custom types
  if (customTankTypes.length === 0) {
    customList.innerHTML = '<div class="no-custom-types">No custom tank types added yet.</div>';
  } else {
    customList.innerHTML = customTankTypes.map(type => `
      <div class="type-item">
        <span class="type-item-name">${type}</span>
        <div class="type-item-actions">
          <button type="button" class="btn-delete" onclick="deleteCustomTankType('${type.replace(/'/g, "\\'")}')"
            title="Delete">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        </div>
      </div>
    `).join('');
  }
}

function showTankTypeOptions() {
  const input = document.getElementById('tankTypeInput');
  input.focus();
  // Trigger the datalist by simulating a click
  input.click();
}

// Initialize app when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
