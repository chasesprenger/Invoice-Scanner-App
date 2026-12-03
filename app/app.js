if (typeof pdfjsLib !== 'undefined') {
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}
function escapeHtml(value) {
return String(value ?? "")
.replace(/&/g, "&amp;")
.replace(/</g, "&lt;")
.replace(/>/g, "&gt;")
.replace(/"/g, "&quot;")
.replace(/'/g, "&#39;");
}
function sanitizeSubPath(subPath) {
return String(subPath || "")
.replace(/\\/g, "/")
.split("/")
.map(part => part.trim().replace(/[\0:*?"<>|]/g, "-"))
.filter(part => part.length > 0 && part !== "." && part !== "..")
.join("/");
}
const appState = {
invoices: [],
selectedInvoice: null,
isScanning: false,
saveLocation: "",
customVendorRules: []
};
let pendingActionAfterSaveLocation = null;
const DEFAULT_DATE_INTERVALS = [
{ start: 1, end: 7, folder: "1-7" },
{ start: 8, end: 14, folder: "8-14" },
{ start: 15, end: 21, folder: "15-21" },
{ start: 22, end: 28, folder: "22-28" },
{ start: 29, end: 31, folder: "29-31" }
];
let activeDateIntervals = [...DEFAULT_DATE_INTERVALS];
const INTERVAL_PRESETS = {
"7day": "1-7, 8-14, 15-21, 22-28, 29-31",
"biweekly": "1-15, 16-31",
"10day": "1-10, 11-20, 21-31",
"fullmonth": "Full Month"
};
const DEFAULT_BUYER_EXCLUSIONS = [
"university", "university dining", "campus dining", "campus market",
"traditions", "dining services", "dining hall", "student union",
"student life", "food service", "commons", "cafeteria",
"accounts payable", "bill to", "ship to", "sold to"
];
let activeBuyerExclusions = [...DEFAULT_BUYER_EXCLUSIONS];
function parseBuyerExclusionsText(text) {
if (!text) return [];
return text
.split(/[\r\n,]+/)
.map(w => w.trim().toLowerCase())
.filter(w => w.length > 0);
}
function formatBuyerExclusions(list) {
return list.join(", ");
}
function parseIntervalString(str) {
if (!str || str.toLowerCase().includes("full month") || str.toLowerCase().includes("single")) {
return [{ start: 1, end: 31, folder: "Full Month" }];
}
const parts = str.split(/[\r\n,;]+/);
const result = [];
for (const part of parts) {
const trimmed = part.trim();
if (!trimmed) continue;
const match = trimmed.match(/^(\d{1,2})\s*[-–—to]+\s*(\d{1,2}|end)$/i);
if (match) {
const start = parseInt(match[1], 10);
const end = match[2].toLowerCase() === "end" ? 31 : parseInt(match[2], 10);
result.push({ start, end, folder: trimmed });
} else {
result.push({ start: 1, end: 31, folder: trimmed });
}
}
return result.length > 0 ? result : [...DEFAULT_DATE_INTERVALS];
}
function formatIntervalsToString(intervals) {
if (intervals.length === 1 && intervals[0].folder.toLowerCase().includes("full month")) {
return "Full Month";
}
return intervals.map(i => i.folder).join(", ");
}
const DEFAULT_PROFILES = [
{
id: "profile_dining_invoices",
name: "Dining Invoice Sorting",
icon: "📄",
description: "Sort dining vendor invoices into Year → Month → Interval → Vendor Name folders",
isDefault: true,
folderTemplate: "{YEAR}/{MONTH}/{INTERVAL}/{FILENAME}",
filenameTemplate: "{VENDOR} {M}.{D}.{YY}{EXT}",
vendorKey: `Brandt Meat Company = Northern Haserot
Brandt = Northern Haserot
Brandt Meats = Northern Haserot
Northern Haserot = Northern Haserot
Coca-Cola = Coke
Coca Cola = Coke
Coke = Coke
US Foods (CHEMI) = US Chemical
US Foods (PAPE) = US Paper
US Chemical = US Chemical
US Paper = US Paper
US Foods = US Foods`,
buyerExclusions: ["university", "university dining", "campus dining", "campus market",
"traditions", "dining services", "dining hall", "student union",
"student life", "food service", "commons", "cafeteria",
"accounts payable", "bill to", "ship to", "sold to"],
dateIntervals: [
{ start: 1, end: 7, folder: "1-7" },
{ start: 8, end: 14, folder: "8-14" },
{ start: 15, end: 21, folder: "15-21" },
{ start: 22, end: 28, folder: "22-28" },
{ start: 29, end: 31, folder: "29-31" }
],
reviewFolders: {
noDate: "Needs_Review/Date_Review",
noVendor: "Needs_Review/Vendor_Review",
noMatch: "Needs_Review/General_Review"
},
customFields: []
},
{
id: "profile_employee_training",
name: "Employee Training Documents",
icon: "🎓",
description: "Sort employee training certificates and records by Year → Month → Interval → Employee Name",
isDefault: false,
folderTemplate: "Training/{YEAR}/{MONTH}/{INTERVAL}/{VENDOR}/{FILENAME}",
filenameTemplate: "{VENDOR} Training {M}.{D}.{YY}{EXT}",
vendorKey: "",
buyerExclusions: [],
dateIntervals: [
{ start: 1, end: 7, folder: "1-7" },
{ start: 8, end: 14, folder: "8-14" },
{ start: 15, end: 21, folder: "15-21" },
{ start: 22, end: 28, folder: "22-28" },
{ start: 29, end: 31, folder: "29-31" }
],
reviewFolders: {
noDate: "Unsorted_Training/Needs_Date",
noVendor: "Unsorted_Training/Needs_Name",
noMatch: "Unsorted_Training/General"
},
customFields: []
},
{
id: "profile_general_sorting",
name: "General File Sorting",
icon: "📁",
description: "General administrative document sorting by Year → Month → Interval",
isDefault: false,
folderTemplate: "{YEAR}/{MONTH}/{INTERVAL}/{FILENAME}",
filenameTemplate: "{VENDOR} {M}.{D}.{YY}{EXT}",
vendorKey: "",
buyerExclusions: [],
dateIntervals: [
{ start: 1, end: 7, folder: "1-7" },
{ start: 8, end: 14, folder: "8-14" },
{ start: 15, end: 21, folder: "15-21" },
{ start: 22, end: 28, folder: "22-28" },
{ start: 29, end: 31, folder: "29-31" }
],
reviewFolders: {
noDate: "Unsorted/Needs_Date",
noVendor: "Unsorted/Needs_Name",
noMatch: "Unsorted/General"
},
customFields: []
}
];
let allProfiles = [];
let activeProfileId = "profile_dining_invoices";
function loadProfiles() {
try {
const stored = localStorage.getItem("uni_dining_profiles");
if (stored) {
const parsed = JSON.parse(stored);
if (Array.isArray(parsed) && parsed.length > 0) {
allProfiles = parsed;
const storedActiveId = localStorage.getItem("uni_dining_active_profile");
if (storedActiveId && allProfiles.find(p => p.id === storedActiveId)) {
activeProfileId = storedActiveId;
} else {
activeProfileId = allProfiles[0].id;
}
return;
}
}
} catch (e) {
console.warn("Could not load profiles:", e);
}
allProfiles = JSON.parse(JSON.stringify(DEFAULT_PROFILES));
activeProfileId = allProfiles[0].id;
}
function saveProfiles() {
localStorage.setItem("uni_dining_profiles", JSON.stringify(allProfiles));
localStorage.setItem("uni_dining_active_profile", activeProfileId);
}
function getActiveProfile() {
return allProfiles.find(p => p.id === activeProfileId) || allProfiles[0];
}
function showRetroConfirmModal(options) {
const {
title = "Confirm Reset Action",
heading = "Confirm Reset",
message = "Are you sure you want to proceed?",
subtext = "This action will update your settings.",
icon = "⚠️",
step2Heading = "FINAL CONFIRMATION",
step2Message = "Are you absolutely certain? This action cannot be undone.",
step2Subtext = "Click 'Confirm' below to finalize.",
confirmBtnText = "Confirm Reset",
danger = true,
onConfirm = () => {}
} = options || {};
const modal = document.getElementById("retroConfirmModal");
if (!modal) {
if (window.confirm(`${message}\n\n${subtext}`) && window.confirm(step2Message)) {
onConfirm();
}
return;
}
const titleEl = document.getElementById("confirmModalTitle");
const headingEl = document.getElementById("confirmModalHeading");
const messageEl = document.getElementById("confirmModalMessage");
const subtextEl = document.getElementById("confirmModalSubtext");
const iconEl = document.getElementById("confirmModalIcon");
const stepPill = document.getElementById("confirmModalStepPill");
const btnCancel = document.getElementById("confirmModalBtnCancel");
const btnClose = document.getElementById("confirmModalBtnClose");
const btnProceed = document.getElementById("confirmModalBtnProceed");
if (titleEl) titleEl.textContent = String(title || "Confirm Action").replace(/<[^>]*>/g, "").trim();
if (iconEl) iconEl.textContent = icon;
let currentStep = 1;
if (headingEl) headingEl.textContent = `Step 1 of 2: ${heading}`;
if (messageEl) messageEl.textContent = message;
if (subtextEl) {
subtextEl.textContent = subtext;
subtextEl.style.display = subtext ? "block" : "none";
}
if (stepPill) {
stepPill.textContent = "STEP 1 / 2";
stepPill.style.background = "#E0E7FF";
stepPill.style.color = "#3730A3";
}
if (btnProceed) {
btnProceed.textContent = "Proceed →";
btnProceed.className = "win-tool-btn win-btn-accent";
btnProceed.style.color = "";
btnProceed.style.borderColor = "";
}
modal.style.display = "flex";
function closeModal() {
modal.style.display = "none";
if (btnProceed) btnProceed.onclick = null;
if (btnCancel) btnCancel.onclick = null;
if (btnClose) btnClose.onclick = null;
}
if (btnCancel) btnCancel.onclick = closeModal;
if (btnClose) btnClose.onclick = closeModal;
if (btnProceed) {
btnProceed.onclick = () => {
if (currentStep === 1) {
currentStep = 2;
if (headingEl) headingEl.textContent = `Step 2 of 2: ${step2Heading}`;
if (messageEl) messageEl.textContent = step2Message;
if (subtextEl) subtextEl.textContent = step2Subtext;
if (stepPill) {
stepPill.textContent = "STEP 2 / 2 - FINAL";
stepPill.style.background = danger ? "#FEE2E2" : "#FEF3C7";
stepPill.style.color = danger ? "#991B1B" : "#92400E";
}
btnProceed.textContent = `✓ ${confirmBtnText}`;
if (danger) {
btnProceed.className = "win-tool-btn win-btn-danger";
btnProceed.style.color = "#BA0C2F";
btnProceed.style.borderColor = "#BA0C2F";
}
} else if (currentStep === 2) {
closeModal();
onConfirm();
}
};
}
}
function confirmTwoStep(initialPrompt, finalPrompt, onConfirm, opts = {}) {
showRetroConfirmModal({
heading: opts.heading || "Confirm Action",
message: initialPrompt,
subtext: opts.subtext || "Please review your selection before continuing.",
icon: opts.icon || "⚠️",
step2Heading: opts.step2Heading || "FINAL CONFIRMATION",
step2Message: finalPrompt || "Are you absolutely certain? This action cannot be undone.",
step2Subtext: opts.step2Subtext || "Click to proceed with this change.",
confirmBtnText: opts.confirmBtnText || "Confirm",
danger: opts.danger !== undefined ? opts.danger : true,
onConfirm: onConfirm
});
}
function isDefaultProfile(profileId) {
const defaultIds = ["profile_dining_invoices", "profile_employee_training", "profile_general_sorting"];
return defaultIds.includes(profileId);
}
function setActiveProfile(profileId) {
const profile = allProfiles.find(p => p.id === profileId);
if (!profile) return;
activeProfileId = profileId;
saveProfiles();
activeBuyerExclusions = [...(profile.buyerExclusions || [])];
activeDateIntervals = JSON.parse(JSON.stringify(profile.dateIntervals || DEFAULT_DATE_INTERVALS));
appState.customVendorRules = parseVendorKeyText(profile.vendorKey || "");
const txtVendorKey = document.getElementById("txtVendorKey");
if (txtVendorKey) txtVendorKey.value = profile.vendorKey || "";
const txtExclusions = document.getElementById("txtBuyerExclusions");
if (txtExclusions) txtExclusions.value = formatBuyerExclusions(activeBuyerExclusions);
const txtIntervals = document.getElementById("txtCustomIntervals");
if (txtIntervals) txtIntervals.value = formatIntervalsToString(activeDateIntervals);
if (appState.invoices.length > 0) {
const shouldReprocess = confirm(`Switch to profile "${profile.name}"?\n\nThis will re-sort ${appState.invoices.length} file(s) in your queue with the new profile's rules.`);
if (shouldReprocess) {
appState.invoices = appState.invoices.map(inv => {
const recalculated = computeInvoiceDetails(inv.rawText, inv.originalFileName, inv.fileBlob);
recalculated.originalPath = inv.originalPath;
return recalculated;
});
if (appState.invoices.length > 0) renderInspector(appState.invoices[0]);
renderQueueTable();
renderFolderTree();
}
}
const badge = document.getElementById("profileBadge");
if (badge) {
badge.classList.remove("profile-switch-animated");
void badge.offsetWidth;
badge.classList.add("profile-switch-animated");
}
const titlebar = document.getElementById("windowTitlebar");
if (titlebar) {
titlebar.classList.remove("topbar-flash-animated");
void titlebar.offsetWidth;
titlebar.classList.add("topbar-flash-animated");
}
renderProfileBadge();
renderProfilesTab();
loadIntervals();
document.getElementById("statusMain").textContent = `Active profile: ${profile.icon} ${profile.name}`;
}
function createProfile(basedOn) {
const base = basedOn ? JSON.parse(JSON.stringify(basedOn)) : {
name: "New Custom Profile",
icon: "📋",
description: "Custom sorting profile",
folderTemplate: "{YEAR}/{MONTH}/{INTERVAL}/{FILENAME}",
filenameTemplate: "{VENDOR} {M}.{D}.{YY}{EXT}",
vendorKey: "",
buyerExclusions: [],
dateIntervals: [
{ start: 1, end: 7, folder: "1-7" },
{ start: 8, end: 14, folder: "8-14" },
{ start: 15, end: 21, folder: "15-21" },
{ start: 22, end: 28, folder: "22-28" },
{ start: 29, end: 31, folder: "29-31" }
],
reviewFolders: { noDate: "Unsorted/Needs_Date", noVendor: "Unsorted/Needs_Name", noMatch: "Unsorted/General" },
customFields: []
};
const newProfile = {
...base,
id: "profile_" + Math.random().toString(36).substr(2, 9),
name: basedOn ? `${basedOn.name} (Copy)` : base.name,
isDefault: false,
createdAt: new Date().toISOString()
};
allProfiles.push(newProfile);
saveProfiles();
renderProfilesTab();
return newProfile;
}
function deleteProfile(profileId) {
const idx = allProfiles.findIndex(p => p.id === profileId);
if (idx === -1) return false;
const profile = allProfiles[idx];
if (isDefaultProfile(profile.id) || profile.isDefault) {
alert(`Built-in system profile "${profile.name}" cannot be deleted. You can duplicate it to create your own custom version.`);
return false;
}
confirmTwoStep(
`Delete custom profile "${profile.name}"?`,
`FINAL CONFIRMATION: Are you sure you want to permanently delete "${profile.name}"? This cannot be undone.`,
() => {
allProfiles.splice(idx, 1);
if (activeProfileId === profileId) {
setActiveProfile(allProfiles[0].id);
}
saveProfiles();
renderProfilesTab();
alert(`✓ Deleted profile "${profile.name}".`);
}
);
return true;
}
function resetProfilesToDefault() {
confirmTwoStep(
"Reset all sorting profiles back to standard university defaults?",
"FINAL CONFIRMATION: This will erase all custom profiles and restore the 3 default profiles (Dining Invoices, Employee Training, General Sorting). Proceed?",
() => {
localStorage.removeItem("uni_dining_profiles");
localStorage.removeItem("uni_dining_active_profile");
allProfiles = JSON.parse(JSON.stringify(DEFAULT_PROFILES));
setActiveProfile(allProfiles[0].id);
renderProfilesTab();
alert("✓ Sorting profiles reset to standard factory defaults.");
}
);
}
function updateActiveProfileFromUI() {
const profile = getActiveProfile();
if (!profile) return;
const txtVendorKey = document.getElementById("txtVendorKey");
if (txtVendorKey) profile.vendorKey = txtVendorKey.value;
profile.buyerExclusions = [...activeBuyerExclusions];
profile.dateIntervals = JSON.parse(JSON.stringify(activeDateIntervals));
saveProfiles();
}
function exportProfileAsJSON(profileId) {
const profile = allProfiles.find(p => p.id === profileId);
if (!profile) return;
const exportData = {
appVersion: "3.5",
exportedAt: new Date().toISOString(),
profiles: [profile]
};
const jsonText = JSON.stringify(exportData, null, 2);
const filename = `${profile.name.replace(/[^a-zA-Z0-9_-]/g, "_")}_profile.json`;
if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
window.webkit.messageHandlers.nativeBridge.postMessage({
action: "saveTextFile",
filename: filename,
content: jsonText
});
} else {
const blob = new Blob([jsonText], { type: "application/json" });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url;
a.download = filename;
document.body.appendChild(a);
a.click();
document.body.removeChild(a);
URL.revokeObjectURL(url);
}
}
function exportAllProfilesAsJSON() {
const exportData = {
appVersion: "3.5",
exportedAt: new Date().toISOString(),
profiles: allProfiles
};
const jsonText = JSON.stringify(exportData, null, 2);
const filename = `all_sorting_profiles_${new Date().toISOString().split('T')[0]}.json`;
if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
window.webkit.messageHandlers.nativeBridge.postMessage({
action: "saveTextFile",
filename: filename,
content: jsonText
});
} else {
const blob = new Blob([jsonText], { type: "application/json" });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url;
a.download = filename;
document.body.appendChild(a);
a.click();
document.body.removeChild(a);
URL.revokeObjectURL(url);
}
}
function importProfilesFromJSON(jsonString) {
try {
const data = JSON.parse(jsonString);
const profiles = data.profiles || (Array.isArray(data) ? data : [data]);
let imported = 0;
for (const profile of profiles) {
if (!profile || typeof profile !== "object" || typeof profile.name !== "string" || typeof profile.folderTemplate !== "string") {
console.warn("Skipping invalid profile:", profile);
continue;
}
profile.id = "profile_" + Math.random().toString(36).substr(2, 9);
profile.name = cleanWhitespace(profile.name).slice(0, 120);
profile.description = typeof profile.description === "string" ? profile.description.slice(0, 500) : "";
profile.icon = typeof profile.icon === "string" ? Array.from(profile.icon).slice(0, 2).join("") : "📄";
profile.isDefault = false;
profile.createdAt = new Date().toISOString();
allProfiles.push(profile);
imported++;
}
if (imported > 0) {
saveProfiles();
renderProfilesTab();
alert(`✓ Imported ${imported} profile(s) successfully!`);
} else {
alert("No valid profiles found in the file.");
}
} catch (e) {
alert("Error importing profiles: " + e.message);
}
}
function resolveTemplate(template, tokens) {
if (!template) return "";
return template.replace(/\{(\w+)\}/g, (match, key) => {
return tokens[key] !== undefined ? tokens[key] : match;
});
}
function renderProfileBadge() {
const badge = document.getElementById("profileBadge");
if (!badge) return;
const profile = getActiveProfile();
if (profile) {
badge.textContent = `${profile.icon} ${profile.name}`;
badge.title = profile.description || profile.name;
}
}
function renderProfilesTab() {
const container = document.getElementById("profilesTabContent");
if (!container) return;
const profile = getActiveProfile();
let cardsHTML = '';
allProfiles.forEach(p => {
const isActive = p.id === activeProfileId;
const isSystemDefault = isDefaultProfile(p.id) || p.isDefault;
const safeId = escapeHtml(p.id);
cardsHTML += `
<div class="profile-card ${isActive ? 'profile-card-active' : ''}" data-profile-id="${safeId}">
<div class="profile-card-header">
<span class="profile-card-icon">${escapeHtml(p.icon)}</span>
<span class="profile-card-name">${escapeHtml(p.name)}</span>
${isActive ? '<span class="profile-active-badge">ACTIVE</span>' : ''}
${isSystemDefault ? '<span class="profile-system-badge" title="Built-In University Starter Profile">DEFAULT SYSTEM</span>' : '<span class="profile-custom-badge">CUSTOM</span>'}
</div>
<div class="profile-card-desc">${escapeHtml(p.description || '')}</div>
<div class="profile-card-meta">
<code>${escapeHtml(p.folderTemplate)}</code>
</div>
<div class="profile-card-actions">
${!isActive ? `<button class="win-tool-btn profile-btn-activate" data-pid="${safeId}">Activate</button>` : ''}
<button class="win-tool-btn profile-btn-duplicate" data-pid="${safeId}">Duplicate</button>
<button class="win-tool-btn profile-btn-export" data-pid="${safeId}">Export</button>
${!isSystemDefault ? `<button class="win-tool-btn profile-btn-delete" data-pid="${safeId}" style="color:#BA0C2F;">Delete</button>` : ''}
</div>
</div>`;
});
const tokenRef = `
<div class="template-token-ref">
<span class="token-badge">{YEAR}</span> <span class="token-badge">{MONTH}</span>
<span class="token-badge">{INTERVAL}</span> <span class="token-badge">{VENDOR}</span>
<span class="token-badge">{FILENAME}</span> <span class="token-badge">{M}</span>
<span class="token-badge">{D}</span> <span class="token-badge">{YY}</span>
<span class="token-badge">{EXT}</span>
</div>`;
let previewPath = '';
if (profile) {
const sampleTokens = {
YEAR: '2026', MONTH: 'August', INTERVAL: '15-21',
VENDOR: 'US Foods', FILENAME: 'US Foods 8.15.26.pdf',
M: '8', D: '15', YY: '26', EXT: '.pdf'
};
const resolvedFilename = resolveTemplate(profile.filenameTemplate || '{VENDOR} {M}.{D}.{YY}{EXT}', sampleTokens);
sampleTokens.FILENAME = resolvedFilename;
previewPath = resolveTemplate(profile.folderTemplate || '{YEAR}/{MONTH}/{FILENAME}', sampleTokens);
}
container.innerHTML = `
<div class="rules-editor">
<h4>
<svg class="pixel-icon" viewBox="0 0 16 16"><rect x="2" y="1" width="12" height="14" fill="#D4D0C8" stroke="#000" stroke-width="1"/><rect x="4" y="3" width="8" height="2" fill="#BA0C2F"/><line x1="4" y1="7" x2="12" y2="7" stroke="#000"/><line x1="4" y1="9" x2="12" y2="9" stroke="#000"/><line x1="4" y1="11" x2="10" y2="11" stroke="#000"/></svg>
Sorting Profiles
</h4>
<p style="font-size: 11px; margin-bottom: 10px;">
Create and manage sorting profiles for different document types. Each profile has its own folder structure, naming convention, vendor key, and exclusion filter. Switch between profiles to instantly reconfigure the sorting engine.
</p>
<div style="display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap;">
<button class="win-tool-btn win-btn-accent" id="btnNewProfile">
<svg class="pixel-icon" viewBox="0 0 16 16"><rect x="2" y="2" width="12" height="12" fill="#00AA00" stroke="#000" stroke-width="1"/><line x1="8" y1="4" x2="8" y2="12" stroke="#FFF" stroke-width="2"/><line x1="4" y1="8" x2="12" y2="8" stroke="#FFF" stroke-width="2"/></svg>
New Profile
</button>
<button class="win-tool-btn" id="btnImportProfile">
<svg class="pixel-icon" viewBox="0 0 16 16"><path d="M1 3h5l2 2h7v9H1z" fill="#FFD700" stroke="#000" stroke-width="1"/><polygon points="8,7 8,11 6,11 9,14 12,11 10,11 10,7" fill="#BA0C2F"/></svg>
Import Profile (.json)...
</button>
<input type="file" id="profileImportInput" accept=".json" style="display: none;">
<button class="win-tool-btn" id="btnExportAllProfiles">
<svg class="pixel-icon" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="11" fill="#D2A679" stroke="#000" stroke-width="1"/><line x1="2" y1="7" x2="14" y2="7" stroke="#000"/><rect x="6" y="3" width="4" height="11" fill="#E6C280"/></svg>
Export All Profiles
</button>
<button class="win-tool-btn" id="btnResetProfilesDefault" title="Reset all sorting profiles back to factory defaults">
<svg class="pixel-icon" viewBox="0 0 16 16"><path d="M8 2a6 6 0 1 1-5.5 3.5L1 4v5h5L3.8 6.8A4.5 4.5 0 1 0 8 3.5V2z" fill="#000"/></svg>
Reset Profiles to Default
</button>
</div>
<div id="profileCardsList">${cardsHTML}</div>
<hr style="margin: 14px 0; border: none; border-top: 1px solid #aaa;">
<h4>
<svg class="pixel-icon" viewBox="0 0 16 16"><path d="M1 3h5l2 2h7v9H1z" fill="#FFD700" stroke="#000" stroke-width="1"/><rect x="3" y="6" width="10" height="5" fill="#FFE87C"/></svg>
Active Profile Editor: ${profile ? escapeHtml(profile.icon + ' ' + profile.name) : ''}
</h4>
<div style="display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; align-items: center; margin-bottom: 10px;">
<label style="font-size: 11px; font-weight: bold;">Profile Name:</label>
<input type="text" id="editProfileName" class="win-input" value="${profile ? escapeHtml(profile.name) : ''}" style="font-size: 11px;">
<label style="font-size: 11px; font-weight: bold;">Icon:</label>
<select id="editProfileIcon" class="win-input" style="font-size: 14px; width: auto;">
${['📄','🎓','📁','📋','🧾','📊','🏥','🍽️','🔧','📦','💼','🏛️','📝','🗂️','📑'].map(e =>
`<option value="${e}" ${profile && profile.icon === e ? 'selected' : ''}>${e}</option>`
).join('')}
</select>
<label style="font-size: 11px; font-weight: bold;">Description:</label>
<input type="text" id="editProfileDesc" class="win-input" value="${profile ? escapeHtml(profile.description || '') : ''}" style="font-size: 11px;">
</div>
<div style="margin-bottom: 10px;">
<label style="font-size: 11px; font-weight: bold; display: block; margin-bottom: 3px;">Folder Template:</label>
${tokenRef}
<input type="text" id="editFolderTemplate" class="win-input" value="${profile ? escapeHtml(profile.folderTemplate) : ''}" style="width: 100%; font-family: 'JetBrains Mono', monospace; font-size: 11px; margin-top: 4px;">
</div>
<div style="margin-bottom: 10px;">
<label style="font-size: 11px; font-weight: bold; display: block; margin-bottom: 3px;">Filename Template:</label>
<input type="text" id="editFilenameTemplate" class="win-input" value="${profile ? escapeHtml(profile.filenameTemplate) : ''}" style="width: 100%; font-family: 'JetBrains Mono', monospace; font-size: 11px;">
</div>
<div class="template-preview">
<span style="font-size: 10px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px;">Live Preview:</span>
<code id="templatePreviewPath">${escapeHtml(previewPath)}</code>
</div>
<div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-top: 10px;">
<div>
<label style="font-size: 10px; font-weight: bold; display: block;">No Date Review Folder:</label>
<input type="text" id="editReviewNoDate" class="win-input" value="${profile && profile.reviewFolders ? escapeHtml(profile.reviewFolders.noDate) : 'Needs_Review/Date_Review'}" style="font-size: 10px; width: 100%;">
</div>
<div>
<label style="font-size: 10px; font-weight: bold; display: block;">No Vendor Review Folder:</label>
<input type="text" id="editReviewNoVendor" class="win-input" value="${profile && profile.reviewFolders ? escapeHtml(profile.reviewFolders.noVendor) : 'Needs_Review/Vendor_Review'}" style="font-size: 10px; width: 100%;">
</div>
<div>
<label style="font-size: 10px; font-weight: bold; display: block;">General Review Folder:</label>
<input type="text" id="editReviewNoMatch" class="win-input" value="${profile && profile.reviewFolders ? escapeHtml(profile.reviewFolders.noMatch) : 'Needs_Review/General_Review'}" style="font-size: 10px; width: 100%;">
</div>
</div>
<div style="display: flex; gap: 8px; margin-top: 12px;">
<button class="win-tool-btn win-btn-accent" id="btnSaveProfileEdits">
<svg class="pixel-icon" viewBox="0 0 16 16"><rect x="1" y="1" width="14" height="14" fill="#000080" stroke="#000" stroke-width="1"/><rect x="4" y="1" width="8" height="6" fill="#D4D0C8"/><rect x="3" y="8" width="10" height="6" fill="#FFF"/></svg>
Save Profile Changes
</button>
</div>
<div id="profileEditorStatus" style="font-size: 10.5px; font-style: italic; margin-top: 6px;"></div>
</div>`;
attachProfileTabListeners();
}
function attachProfileTabListeners() {
document.querySelectorAll('.profile-btn-activate').forEach(btn => {
btn.addEventListener('click', () => setActiveProfile(btn.dataset.pid));
});
document.querySelectorAll('.profile-btn-duplicate').forEach(btn => {
btn.addEventListener('click', () => {
const source = allProfiles.find(p => p.id === btn.dataset.pid);
if (source) createProfile(source);
});
});
document.querySelectorAll('.profile-btn-export').forEach(btn => {
btn.addEventListener('click', () => exportProfileAsJSON(btn.dataset.pid));
});
document.querySelectorAll('.profile-btn-delete').forEach(btn => {
btn.addEventListener('click', () => deleteProfile(btn.dataset.pid));
});
const btnNew = document.getElementById('btnNewProfile');
if (btnNew) btnNew.addEventListener('click', () => {
const np = createProfile(null);
setActiveProfile(np.id);
});
const btnResetProf = document.getElementById('btnResetProfilesDefault');
if (btnResetProf) {
btnResetProf.addEventListener('click', resetProfilesToDefault);
}
const btnImport = document.getElementById('btnImportProfile');
const importInput = document.getElementById('profileImportInput');
if (btnImport && importInput) {
btnImport.addEventListener('click', () => importInput.click());
importInput.addEventListener('change', (e) => {
if (e.target.files && e.target.files[0]) {
const reader = new FileReader();
reader.onload = (evt) => importProfilesFromJSON(evt.target.result);
reader.readAsText(e.target.files[0]);
importInput.value = '';
}
});
}
const btnExportAll = document.getElementById('btnExportAllProfiles');
if (btnExportAll) btnExportAll.addEventListener('click', exportAllProfilesAsJSON);
const btnSave = document.getElementById('btnSaveProfileEdits');
if (btnSave) btnSave.addEventListener('click', () => {
const profile = getActiveProfile();
if (!profile) return;
profile.name = document.getElementById('editProfileName').value || profile.name;
profile.icon = document.getElementById('editProfileIcon').value || profile.icon;
profile.description = document.getElementById('editProfileDesc').value || '';
profile.folderTemplate = document.getElementById('editFolderTemplate').value || '{YEAR}/{MONTH}/{FILENAME}';
profile.filenameTemplate = document.getElementById('editFilenameTemplate').value || '{VENDOR} {M}.{D}.{YY}{EXT}';
profile.reviewFolders = {
noDate: document.getElementById('editReviewNoDate').value || 'Needs_Review/Date_Review',
noVendor: document.getElementById('editReviewNoVendor').value || 'Needs_Review/Vendor_Review',
noMatch: document.getElementById('editReviewNoMatch').value || 'Needs_Review/General_Review'
};
saveProfiles();
renderProfileBadge();
appState.invoices = appState.invoices.map(inv => {
const recalculated = computeInvoiceDetails(inv.rawText, inv.originalFileName, inv.fileBlob);
recalculated.originalPath = inv.originalPath;
return recalculated;
});
if (appState.invoices.length > 0) renderInspector(appState.invoices[0]);
renderQueueTable();
renderFolderTree();
updateTemplatePreview();
document.getElementById('profileEditorStatus').textContent = '✓ Profile saved & applied to queue!';
renderProfilesTab();
});
const folderInput = document.getElementById('editFolderTemplate');
const filenameInput = document.getElementById('editFilenameTemplate');
if (folderInput) folderInput.addEventListener('input', updateTemplatePreview);
if (filenameInput) filenameInput.addEventListener('input', updateTemplatePreview);
}
function updateTemplatePreview() {
const folderTemplate = document.getElementById('editFolderTemplate')?.value || '{YEAR}/{MONTH}/{FILENAME}';
const filenameTemplate = document.getElementById('editFilenameTemplate')?.value || '{VENDOR} {M}.{D}.{YY}{EXT}';
const sampleTokens = {
YEAR: '2026', MONTH: 'August', INTERVAL: '15-21',
VENDOR: 'US Foods', M: '8', D: '15', YY: '26', EXT: '.pdf'
};
sampleTokens.FILENAME = resolveTemplate(filenameTemplate, sampleTokens);
const preview = resolveTemplate(folderTemplate, sampleTokens);
const el = document.getElementById('templatePreviewPath');
if (el) el.textContent = preview;
}
const MONTH_NAMES = [
"January", "February", "March", "April", "May", "June",
"July", "August", "September", "October", "November", "December"
];
const EXACT_DATE_CAPTURE = "(\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|[A-Za-z]{3,9}\\.?\\s+\\d{1,2},?\\s+\\d{2,4}|\\d{1,2}\\s+[A-Za-z]{3,9}\\.?\\s+\\d{2,4})";
const DATE_FIELD_PRECEDENCE = [
{ label: "Invoice Date", regex: new RegExp(`(?:invoice\\s*date|inv\\s*date|billing\\s*date|invoice\\s*#?\\s*date)[:\\s]+${EXACT_DATE_CAPTURE}`, 'i') },
{ label: "Completed", regex: new RegExp(`(?:completed|complete|completion\\s*date)[:\\s]+${EXACT_DATE_CAPTURE}`, 'i') },
{ label: "Date", regex: new RegExp(`\\bdate[:\\s]+${EXACT_DATE_CAPTURE}`, 'i') }
];
const IGNORED_DATE_PATTERNS = [
/\border\s*date/i,
/\bdelivery\s*date/i,
/\bship\s*date/i,
/\bshipping\s*date/i,
/\bdue\s*date/i,
/\barrival\s*date/i,
/\bpo\s*date/i
];
function cleanWhitespace(str) {
if (!str) return "";
return str.replace(/\s+/g, ' ').trim();
}
const SVG_ICONS = {
folder: `<svg class="pixel-icon" viewBox="0 0 16 16"><path d="M1 2h5l2 2h7v9H1z" fill="#FFD700" stroke="#000" stroke-width="1"/><rect x="3" y="5" width="10" height="6" fill="#FFE87C"/></svg>`,
folderReview: `<svg class="pixel-icon" viewBox="0 0 16 16"><path d="M1 2h5l2 2h7v9H1z" fill="#D4A017" stroke="#000" stroke-width="1"/><rect x="3" y="5" width="10" height="6" fill="#FFE87C"/><circle cx="11" cy="8" r="2" fill="#BA0C2F"/></svg>`,
doc: `<svg class="pixel-icon" viewBox="0 0 16 16"><path d="M3 1h7l4 4v9H3z" fill="#FFF" stroke="#000" stroke-width="1"/><polygon points="10,1 10,5 14,5" fill="#D4D0C8" stroke="#000" stroke-width="0.5"/><line x1="5" y1="6" x2="9" y2="6" stroke="#BA0C2F"/><line x1="5" y1="8" x2="12" y2="8" stroke="#000"/><line x1="5" y1="10" x2="12" y2="10" stroke="#000"/><line x1="5" y1="12" x2="10" y2="12" stroke="#000"/></svg>`
};
function parseVendorKeyText(text) {
const rules = [];
const lines = text.split("\n");
for (const rawLine of lines) {
const line = cleanWhitespace(rawLine);
if (!line || line.startsWith("#") || line.startsWith("//")) continue;
const parts = line.split("=");
if (parts.length >= 2) {
const alias = cleanWhitespace(parts[0]);
const target = cleanWhitespace(parts.slice(1).join("="));
if (alias && target) {
const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
rules.push({
rawAlias: alias,
target: target,
regex: new RegExp(`\\b${escaped}\\b`, 'i'),
fallbackRegex: new RegExp(escaped, 'i')
});
}
}
}
return rules;
}
function sanitizeData(text) {
return text.replace(/\b(?:\d[ -]*?){13,19}\b/g, "[REDACTED_NUM]");
}
function isBuyerLine(line) {
const lower = cleanWhitespace(line).toLowerCase();
return activeBuyerExclusions.some(kw => lower.includes(kw));
}
function parseDateString(rawStr) {
if (!rawStr) return null;
const clean = cleanWhitespace(rawStr).replace(/[\r\n\t;]/g, " ");
const numMatch = clean.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
if (numMatch) {
let month = parseInt(numMatch[1], 10);
let day = parseInt(numMatch[2], 10);
let year = parseInt(numMatch[3], 10);
if (year < 100) year += 2000;
if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2000 && year <= 2040) {
return new Date(year, month - 1, day);
}
}
const monthMap = {
jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11
};
const textMatch = clean.match(/(?:([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2,4})|(\d{1,2})[-/\s]+([A-Za-z]{3,9})\.?[-/\s]+(\d{2,4}))/i);
if (textMatch) {
let mStr = textMatch[1] || textMatch[5];
let dStr = textMatch[2] || textMatch[4];
let yStr = textMatch[3] || textMatch[6];
const mPrefix = mStr.toLowerCase().slice(0, 3);
if (monthMap[mPrefix] !== undefined) {
let month = monthMap[mPrefix];
let day = parseInt(dStr, 10);
let year = parseInt(yStr, 10);
if (year < 100) year += 2000;
if (day >= 1 && day <= 31 && year >= 2000 && year <= 2040) {
return new Date(year, month, day);
}
}
}
const d = new Date(clean);
if (!isNaN(d.getTime()) && d.getFullYear() >= 2000 && d.getFullYear() <= 2040) {
return d;
}
return null;
}
function extractDateFromText(text) {
if (!text) return { date: null, raw: null, field: null, confidence: 0.0 };
for (const rule of DATE_FIELD_PRECEDENCE) {
const match = text.match(rule.regex);
if (match) {
const parsed = parseDateString(match[1]);
if (parsed) {
return { date: parsed, raw: match[1].trim(), field: rule.label, confidence: 0.98 };
}
}
}
const rawLines = text.split("\n").map(l => cleanWhitespace(l)).filter(Boolean);
for (const rule of DATE_FIELD_PRECEDENCE) {
for (let i = 0; i < rawLines.length; i++) {
const line = rawLines[i];
const match = line.match(rule.regex);
if (match) {
const parsed = parseDateString(match[1]);
if (parsed) {
return { date: parsed, raw: match[1].trim(), field: rule.label, confidence: 0.98 };
}
}
const labelRegex = new RegExp(`^(?:${rule.label}|invoice\\s*date|inv\\s*date|billing\\s*date|completed|complete)[:\\s]*$`, 'i');
if (labelRegex.test(line) && i + 1 < rawLines.length) {
const nextLine = rawLines[i + 1];
if (!/(?:date|completed|order|total|customer|sold|ship|items):/i.test(nextLine)) {
const parsed = parseDateString(nextLine);
if (parsed) {
return { date: parsed, raw: nextLine.trim(), field: rule.label, confidence: 0.95 };
}
}
}
}
}
const generalDateRegex = /\b(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})\b/g;
for (const line of rawLines) {
if (IGNORED_DATE_PATTERNS.some(ign => ign.test(line))) {
continue;
}
let m;
while ((m = generalDateRegex.exec(line)) !== null) {
const parsed = parseDateString(m[1]);
if (parsed) {
return { date: parsed, raw: m[1].trim(), field: "Document Date", confidence: 0.80 };
}
}
}
const writtenDateRegex = /\b(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2,4})|(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?,?\s+(\d{2,4}))\b/gi;
for (const line of rawLines) {
if (IGNORED_DATE_PATTERNS.some(ign => ign.test(line))) continue;
let m;
while ((m = writtenDateRegex.exec(line)) !== null) {
const parsed = parseDateString(m[0]);
if (parsed) {
return { date: parsed, raw: m[0].trim(), field: "Document Date", confidence: 0.80 };
}
}
}
return { date: null, raw: null, field: null, confidence: 0.0 };
}
function extractVendorFromText(text) {
const clean = cleanWhitespace(text);
for (const rule of appState.customVendorRules) {
if (rule.regex.test(clean) || rule.fallbackRegex.test(clean)) {
if (rule.target.toLowerCase() === "us foods" || rule.rawAlias.toLowerCase().includes("us foods")) {
if (/\bchemi/i.test(clean) || /\bchemical/i.test(clean) || /\bsanitation/i.test(clean)) {
return { vendor: "US Chemical", confidence: 0.98 };
}
if (/\bpape/i.test(clean) || /\bpaper/i.test(clean) || /\bdisposables/i.test(clean)) {
return { vendor: "US Paper", confidence: 0.98 };
}
}
return { vendor: cleanWhitespace(rule.target), confidence: 0.98 };
}
}
if (/us\s*foods/i.test(clean) || /us\s*chemi/i.test(clean)) {
if (/chemi/i.test(clean) || /chemical/i.test(clean)) {
return { vendor: "US Chemical", confidence: 0.98 };
}
if (/pape/i.test(clean) || /paper/i.test(clean)) {
return { vendor: "US Paper", confidence: 0.98 };
}
return { vendor: "US Foods", confidence: 0.95 };
}
const divMatch = clean.match(/a\s+division\s+of\s+([^\r\n,]+)/i);
if (divMatch) {
let rawDiv = cleanWhitespace(divMatch[1]);
rawDiv = rawDiv.split(/(?:please\s+remit|p\.?o\.?\s+box|\d{3}-\d{3}|customer|sold|ship)/i)[0].trim();
if (rawDiv && !isBuyerLine(rawDiv)) {
for (const rule of appState.customVendorRules) {
if (rule.regex.test(rawDiv) || rule.fallbackRegex.test(rawDiv)) {
return { vendor: cleanWhitespace(rule.target), confidence: 0.95 };
}
}
return { vendor: cleanWhitespace(rawDiv), confidence: 0.90 };
}
}
if (/\bbrandt\b/i.test(clean)) {
return { vendor: "Northern Haserot", confidence: 0.95 };
}
const lines = text.split("\n").map(l => cleanWhitespace(l)).filter(Boolean).slice(0, 25);
const companyPattern = /\b([A-Za-z0-9\s&'-]+?\s+(?:meat|meats|produce|dairy|bakery|foods|food|beverage|beverages|distributing|distribution|services|service|company|co|inc|llc|corp|supply|paper|chemical))\b/i;
for (const line of lines) {
if (isBuyerLine(line) || /^(xerox|scan_|page\s+\d|invoice|order|date|completed|remit|customer|sold|ship)/i.test(line)) continue;
const match = line.match(companyPattern);
if (match) {
const detected = cleanWhitespace(match[1]);
for (const rule of appState.customVendorRules) {
if (rule.regex.test(detected) || rule.fallbackRegex.test(detected)) {
return { vendor: cleanWhitespace(rule.target), confidence: 0.90 };
}
}
return { vendor: detected, confidence: 0.80 };
}
}
for (const line of lines) {
if (isBuyerLine(line) || /^(xerox|scan_|page\s+\d|invoice|order|date|completed|remit|customer|sold|ship|total|subtotal)/i.test(line)) continue;
if (line.length > 2 && line.length < 40 && !/\d{4,}/.test(line)) {
return { vendor: cleanWhitespace(line), confidence: 0.60 };
}
}
return { vendor: "Unknown_Vendor", confidence: 0.10 };
}
function getIntervalFolder(date) {
if (!activeDateIntervals || activeDateIntervals.length === 0) return "1-7";
if (activeDateIntervals.length === 1 && activeDateIntervals[0].folder.toLowerCase().includes("full month")) {
return "";
}
const day = date.getDate();
for (const interval of activeDateIntervals) {
if (day >= interval.start && day <= interval.end) {
return interval.folder;
}
}
return activeDateIntervals[activeDateIntervals.length - 1].folder;
}
function computeInvoiceDetails(rawText, originalFileName, fileBlob = null) {
const sanitized = sanitizeData(rawText);
const vendorResult = extractVendorFromText(sanitized);
const dateResult = extractDateFromText(sanitized);
let finalBlob = fileBlob;
const cleanVendor = cleanWhitespace(vendorResult.vendor);
const hasValidDate = !!dateResult.date;
const hasValidVendor = cleanVendor && cleanVendor !== "Unknown_Vendor" && vendorResult.confidence >= 0.5;
const origExt = originalFileName.includes('.') ? '.' + originalFileName.split('.').pop() : '.pdf';
let formattedFilename = cleanWhitespace(originalFileName);
let interval = "--";
let monthStr = "--";
let yearStr = "--";
let targetSubPath = "";
let status = "Ready";
let reviewCategory = null;
if (hasValidDate && hasValidVendor) {
const d = dateResult.date;
const year = d.getFullYear();
const yearShort = String(year).slice(-2);
const monthName = MONTH_NAMES[d.getMonth()];
const day = d.getDate();
interval = getIntervalFolder(d);
monthStr = monthName;
yearStr = String(year);
const profile = getActiveProfile();
const tokens = {
YEAR: yearStr, MONTH: monthName, INTERVAL: interval || 'Full Month',
VENDOR: cleanVendor, M: String(d.getMonth() + 1), D: String(day),
YY: yearShort, EXT: origExt
};
formattedFilename = cleanWhitespace(resolveTemplate(profile.filenameTemplate || '{VENDOR} {M}.{D}.{YY}{EXT}', tokens));
tokens.FILENAME = formattedFilename;
targetSubPath = resolveTemplate(profile.folderTemplate || '{YEAR}/{MONTH}/{INTERVAL}/{FILENAME}', tokens);
targetSubPath = targetSubPath.replace(/\/\//g, '/');
if (interval === '' || interval === 'Full Month') interval = 'Full Month';
status = "Ready";
} else if (hasValidVendor && !hasValidDate) {
const profile = getActiveProfile();
const reviewFolder = (profile.reviewFolders && profile.reviewFolders.noDate) || 'Needs_Review/Date_Review';
reviewCategory = "Date_Review";
formattedFilename = cleanWhitespace(`${cleanVendor} (Needs Date Review)${origExt}`);
targetSubPath = `${reviewFolder}/${formattedFilename}`;
status = "Needs Date Review";
} else if (hasValidDate && !hasValidVendor) {
const profile = getActiveProfile();
const reviewFolder = (profile.reviewFolders && profile.reviewFolders.noVendor) || 'Needs_Review/Vendor_Review';
reviewCategory = "Vendor_Review";
const d = dateResult.date;
const yearShort = String(d.getFullYear()).slice(-2);
const baseName = originalFileName.replace(/\.[^/.]+$/, "");
formattedFilename = cleanWhitespace(`Unknown Vendor ${d.getMonth() + 1}.${d.getDate()}.${yearShort} - ${baseName}${origExt}`);
targetSubPath = `${reviewFolder}/${formattedFilename}`;
status = "Needs Vendor Review";
} else {
const profile = getActiveProfile();
const reviewFolder = (profile.reviewFolders && profile.reviewFolders.noMatch) || 'Needs_Review/General_Review';
reviewCategory = "General_Review";
formattedFilename = cleanWhitespace(originalFileName);
targetSubPath = `${reviewFolder}/${formattedFilename}`;
status = "Needs General Review";
}
if (!formattedFilename || formattedFilename.trim() === '') {
formattedFilename = cleanWhitespace(originalFileName);
}
formattedFilename = formattedFilename.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-");
targetSubPath = sanitizeSubPath(targetSubPath) || formattedFilename;
const targetPath = appState.saveLocation ? `${appState.saveLocation}/${targetSubPath}` : targetSubPath;
const overallConfidence = ((vendorResult.confidence * 0.5) + (dateResult.confidence * 0.5)) * 100;
return {
id: "inv_" + Math.random().toString(36).substr(2, 9),
originalFileName: cleanWhitespace(originalFileName),
originalPath: null,
rawText: sanitized,
fileBlob: finalBlob,
vendor: cleanVendor,
date: dateResult.date,
rawDateStr: dateResult.raw,
dateField: dateResult.field,
interval,
yearStr,
monthStr,
formattedFilename,
targetSubPath,
targetPath,
confidence: Math.round(overallConfidence),
status,
reviewCategory
};
}
async function extractTextFromPdfBlob(fileBlob) {
try {
const arrayBuffer = await fileBlob.arrayBuffer();
if (typeof pdfjsLib !== 'undefined') {
try {
const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
const pdf = await loadingTask.promise;
let fullText = "";
for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
const page = await pdf.getPage(pageNum);
const textContent = await page.getTextContent();
const linesByY = {};
for (const item of textContent.items) {
if (!item.str || item.str.trim() === '') continue;
const y = Math.round(item.transform ? item.transform[5] : 0);
let matchedY = Object.keys(linesByY).find(k => Math.abs(Number(k) - y) <= 4);
if (matchedY !== undefined) {
linesByY[matchedY].push(item.str);
} else {
linesByY[y] = [item.str];
}
}
const sortedYs = Object.keys(linesByY).map(Number).sort((a, b) => b - a);
for (const y of sortedYs) {
const lineText = linesByY[y].join(" ").trim();
if (lineText) {
fullText += lineText + "\n";
}
}
}
if (fullText.trim().length > 15) {
return fullText;
}
if (typeof Tesseract !== 'undefined') {
const page = await pdf.getPage(1);
const viewport = page.getViewport({ scale: 2.0 });
const canvas = document.createElement("canvas");
const context = canvas.getContext("2d");
canvas.height = viewport.height;
canvas.width = viewport.width;
await page.render({ canvasContext: context, viewport: viewport }).promise;
const ocrResult = await Tesseract.recognize(canvas, 'eng', {
logger: m => {
if (m.status === 'recognizing text') {
document.getElementById("statEngineStatus").textContent = `OCR: ${Math.round(m.progress * 100)}%`;
}
}
});
if (ocrResult && ocrResult.data && ocrResult.data.text) {
return ocrResult.data.text;
}
}
} catch (pdfErr) {
console.warn("PDF.js parser error, falling back to direct stream reader:", pdfErr);
}
}
const uint8 = new Uint8Array(arrayBuffer);
let rawStr = "";
for (let i = 0; i < uint8.length; i++) {
const b = uint8[i];
if ((b >= 32 && b <= 126) || b === 10 || b === 13) {
rawStr += String.fromCharCode(b);
} else {
rawStr += " ";
}
}
return rawStr;
} catch (err) {
console.warn("PDF extraction error:", err);
return "";
}
}
function updateTelemetryHUD() {
const total = appState.invoices.length;
const sorted = appState.invoices.filter(i => i.status === "Ready").length;
document.getElementById("statQueuedCount").textContent = String(total).padStart(2, '0');
document.getElementById("statSortedCount").textContent = String(sorted).padStart(2, '0');
document.getElementById("queueCountBadge").textContent = total;
if (appState.selectedInvoice) {
document.getElementById("statCurrentInterval").textContent = `[${appState.selectedInvoice.interval}]`;
document.getElementById("statActiveVendor").textContent = appState.selectedInvoice.vendor.toUpperCase();
} else {
document.getElementById("statCurrentInterval").textContent = "--";
document.getElementById("statActiveVendor").textContent = "STANDBY";
}
}
function renderInspector(inv) {
if (!inv) return;
appState.selectedInvoice = inv;
document.getElementById("inspectVendor").value = inv.vendor || "Unknown Vendor";
document.getElementById("inspectDate").value = inv.date ? inv.date.toISOString().split('T')[0] : "(Needs Date Review)";
document.getElementById("inspectDateField").value = inv.dateField || "(No Date Rule)";
document.getElementById("inspectInterval").value = inv.interval || "--";
document.getElementById("inspectFilename").value = inv.formattedFilename || (inv.vendor && inv.vendor !== 'Unknown_Vendor' ? `${inv.vendor} (Needs Date Review).pdf` : inv.originalFileName);
document.getElementById("inspectPath").value = inv.targetPath || (appState.saveLocation ? `${appState.saveLocation}/${inv.targetSubPath}` : inv.targetSubPath);
const confBadge = document.getElementById("inspectConfidenceBadge");
confBadge.textContent = `CONFIDENCE: ${inv.confidence}%`;
confBadge.style.color = inv.confidence >= 80 ? "var(--arcade-green)" : "var(--arcade-amber)";
const routingNote = inv.status === "Ready"
? `→ 7-Day Interval: ${inv.interval}\n→ Target Path: ${inv.targetPath}`
: `→ Review Category: ${inv.status}\n→ Target Path: ${inv.targetPath}`;
document.getElementById("rawOcrConsole").textContent =
`[FILE: ${inv.originalFileName}]\n` +
`[EXTRACTED OCR STREAM]:\n${inv.rawText}\n\n` +
`[HEURISTIC ROUTING DECISION]:\n` +
`→ Vendor Detected: ${inv.vendor} (Confidence: ${inv.confidence}%)\n` +
`→ Date Matched: ${inv.date ? `'${inv.dateField}' → ${inv.date.toLocaleDateString()}` : 'None'}\n` +
routingNote;
updateTelemetryHUD();
}
function renderQueueTable() {
const tbody = document.getElementById("queueTableBody");
tbody.innerHTML = "";
if (appState.invoices.length === 0) {
tbody.innerHTML = `
<tr class="empty-row">
<td colspan="6">No invoices loaded. Click 'Open Invoices...', 'Test Run', or drag & drop files.</td>
</tr>`;
return;
}
appState.invoices.forEach((inv) => {
const tr = document.createElement("tr");
if (appState.selectedInvoice && appState.selectedInvoice.id === inv.id) {
tr.classList.add("selected");
}
const badgeClass = inv.status === "Ready" ? "status-success" : "status-warning";
const dateStr = inv.date ? `${inv.date.getMonth() + 1}/${inv.date.getDate()}/${String(inv.date.getFullYear()).slice(-2)}` : "(No Date)";
const cleanFilename = inv.formattedFilename || (inv.vendor && inv.vendor !== 'Unknown_Vendor' ? `${inv.vendor} (Needs Date Review).pdf` : inv.originalFileName);
tr.innerHTML = `
<td><span class="status-badge ${badgeClass}">${escapeHtml(inv.status)}</span></td>
<td>${escapeHtml(inv.originalFileName)}</td>
<td><strong>${escapeHtml(inv.vendor)}</strong></td>
<td>${escapeHtml(dateStr)}</td>
<td><code>${escapeHtml(inv.interval)}</code></td>
<td class="table-new-filename">${escapeHtml(cleanFilename)}</td>
`;
tr.addEventListener("click", () => {
document.querySelectorAll("#queueTableBody tr").forEach(r => r.classList.remove("selected"));
tr.classList.add("selected");
renderInspector(inv);
});
tbody.appendChild(tr);
});
}
function renderFolderTree() {
const treeContainer = document.getElementById("treeChildrenRoot");
treeContainer.innerHTML = "";
if (appState.invoices.length === 0) {
treeContainer.innerHTML = `<div class="tree-empty-note">(Folder hierarchy will build dynamically as scans are processed)</div>`;
return;
}
function createTreeNode() {
return { _files: [], _folders: {} };
}
const root = createTreeNode();
appState.invoices.forEach(inv => {
const rawPath = inv.targetSubPath || inv.formattedFilename || inv.originalFileName;
const parts = rawPath.split('/').filter(Boolean);
if (parts.length === 0) return;
const filename = parts.pop();
let current = root;
for (const folder of parts) {
if (!current._folders[folder]) {
current._folders[folder] = createTreeNode();
}
current = current._folders[folder];
}
current._files.push(inv);
});
function renderNodeChildren(node, parentElement) {
const folderNames = Object.keys(node._folders).sort((a, b) => {
const aRev = a.toLowerCase().includes("review") || a.toLowerCase().includes("unsorted");
const bRev = b.toLowerCase().includes("review") || b.toLowerCase().includes("unsorted");
if (aRev !== bRev) return aRev ? 1 : -1;
return a.localeCompare(b);
});
folderNames.forEach(folderName => {
const isReviewFolder = folderName.toLowerCase().includes("review") || folderName.toLowerCase().includes("unsorted");
const folderDiv = document.createElement("div");
folderDiv.className = "tree-node";
const icon = isReviewFolder ? SVG_ICONS.folderReview : SVG_ICONS.folder;
const reviewStyle = isReviewFolder ? 'style="color: var(--uni-primary); font-weight: bold;"' : '';
folderDiv.innerHTML = `<span class="tree-node-folder" ${reviewStyle}>${icon} ${escapeHtml(folderName)}</span>`;
const childrenDiv = document.createElement("div");
childrenDiv.className = "tree-children";
renderNodeChildren(node._folders[folderName], childrenDiv);
folderDiv.appendChild(childrenDiv);
parentElement.appendChild(folderDiv);
});
node._files.forEach(inv => {
const fileDiv = document.createElement("div");
fileDiv.className = "tree-node tree-node-file";
fileDiv.innerHTML = `${SVG_ICONS.doc} ${escapeHtml(inv.formattedFilename || inv.originalFileName)}`;
parentElement.appendChild(fileDiv);
});
}
renderNodeChildren(root, treeContainer);
}
function reapplyVendorKeyToQueue() {
const keyText = document.getElementById("txtVendorKey").value;
appState.customVendorRules = parseVendorKeyText(keyText);
localStorage.setItem("uni_dining_vendor_key", keyText);
const activeProfile = getActiveProfile();
if (activeProfile) {
activeProfile.vendorKey = keyText;
saveProfiles();
}
appState.invoices = appState.invoices.map(inv => {
const recalculated = computeInvoiceDetails(inv.rawText, inv.originalFileName, inv.fileBlob);
recalculated.originalPath = inv.originalPath;
return recalculated;
});
if (appState.invoices.length > 0) {
renderInspector(appState.invoices[0]);
}
renderQueueTable();
renderFolderTree();
document.getElementById("statusMain").textContent = `Applied ${appState.customVendorRules.length} vendor rules to queue.`;
}
function reapplyBuyerExclusionsToQueue() {
const text = document.getElementById("txtBuyerExclusions").value;
activeBuyerExclusions = parseBuyerExclusionsText(text);
if (activeBuyerExclusions.length === 0) {
activeBuyerExclusions = [...DEFAULT_BUYER_EXCLUSIONS];
document.getElementById("txtBuyerExclusions").value = formatBuyerExclusions(activeBuyerExclusions);
}
localStorage.setItem("uni_dining_buyer_exclusions", JSON.stringify(activeBuyerExclusions));
const activeProfile = getActiveProfile();
if (activeProfile) {
activeProfile.buyerExclusions = [...activeBuyerExclusions];
saveProfiles();
}
appState.invoices = appState.invoices.map(inv => {
const recalculated = computeInvoiceDetails(inv.rawText, inv.originalFileName, inv.fileBlob);
recalculated.originalPath = inv.originalPath;
return recalculated;
});
if (appState.invoices.length > 0) {
renderInspector(appState.invoices[0]);
}
renderQueueTable();
renderFolderTree();
document.getElementById("statusMain").textContent = `Applied ${activeBuyerExclusions.length} buyer exclusions to queue.`;
alert(`✓ Saved & applied ${activeBuyerExclusions.length} buyer exclusion keywords!`);
}
function loadBuyerExclusions() {
let saved = null;
try {
const stored = localStorage.getItem("uni_dining_buyer_exclusions");
if (stored) saved = JSON.parse(stored);
} catch (e) {}
if (saved && Array.isArray(saved) && saved.length > 0) {
activeBuyerExclusions = saved;
} else {
activeBuyerExclusions = [...DEFAULT_BUYER_EXCLUSIONS];
}
const txt = document.getElementById("txtBuyerExclusions");
if (txt) txt.value = formatBuyerExclusions(activeBuyerExclusions);
}
function resetBuyerExclusions() {
localStorage.removeItem("uni_dining_buyer_exclusions");
activeBuyerExclusions = [...DEFAULT_BUYER_EXCLUSIONS];
const txt = document.getElementById("txtBuyerExclusions");
if (txt) txt.value = formatBuyerExclusions(activeBuyerExclusions);
reapplyBuyerExclusionsToQueue();
}
function reapplyIntervalsToQueue() {
const customText = document.getElementById("txtCustomIntervals").value;
activeDateIntervals = parseIntervalString(customText);
localStorage.setItem("uni_dining_intervals_config", JSON.stringify(activeDateIntervals));
const activeProfile = getActiveProfile();
if (activeProfile) {
activeProfile.dateIntervals = JSON.parse(JSON.stringify(activeDateIntervals));
saveProfiles();
}
const note = document.getElementById("intervalPreviewNote");
if (note) {
if (activeDateIntervals.length === 1 && activeDateIntervals[0].folder.toLowerCase().includes("full month")) {
note.innerHTML = "Active subfolder mode: <code>Single Monthly Folder (No Day Subfolders)</code>";
} else {
note.innerHTML = `Active subfolders: ${activeDateIntervals.map(i => `<code>${escapeHtml(i.folder)}</code>`).join(", ")}`;
}
}
appState.invoices = appState.invoices.map(inv => {
const recalculated = computeInvoiceDetails(inv.rawText, inv.originalFileName, inv.fileBlob);
recalculated.originalPath = inv.originalPath;
return recalculated;
});
if (appState.invoices.length > 0) {
renderInspector(appState.invoices[0]);
}
renderQueueTable();
renderFolderTree();
document.getElementById("statusMain").textContent = `Applied monthly intervals (${formatIntervalsToString(activeDateIntervals)}) to queue.`;
alert(`✓ Saved & applied monthly intervals: ${formatIntervalsToString(activeDateIntervals)}!`);
}
function loadIntervals() {
let saved = null;
try {
const stored = localStorage.getItem("uni_dining_intervals_config");
if (stored) saved = JSON.parse(stored);
} catch (e) {}
if (saved && Array.isArray(saved) && saved.length > 0) {
activeDateIntervals = saved;
} else {
activeDateIntervals = [...DEFAULT_DATE_INTERVALS];
}
const str = formatIntervalsToString(activeDateIntervals);
const txt = document.getElementById("txtCustomIntervals");
const sel = document.getElementById("selIntervalPreset");
if (txt) txt.value = str;
if (sel) {
if (str === INTERVAL_PRESETS["7day"]) sel.value = "7day";
else if (str === INTERVAL_PRESETS["biweekly"]) sel.value = "biweekly";
else if (str === INTERVAL_PRESETS["10day"]) sel.value = "10day";
else if (str.toLowerCase().includes("full month")) sel.value = "fullmonth";
else sel.value = "custom";
}
const note = document.getElementById("intervalPreviewNote");
if (note) {
if (activeDateIntervals.length === 1 && activeDateIntervals[0].folder.toLowerCase().includes("full month")) {
note.innerHTML = "Active subfolder mode: <code>Single Monthly Folder (No Day Subfolders)</code>";
} else {
note.innerHTML = `Active subfolders: ${activeDateIntervals.map(i => `<code>${escapeHtml(i.folder)}</code>`).join(", ")}`;
}
}
}
function resetIntervals() {
localStorage.removeItem("uni_dining_intervals_config");
activeDateIntervals = [...DEFAULT_DATE_INTERVALS];
const txt = document.getElementById("txtCustomIntervals");
const sel = document.getElementById("selIntervalPreset");
if (txt) txt.value = formatIntervalsToString(activeDateIntervals);
if (sel) sel.value = "7day";
reapplyIntervalsToQueue();
}
async function processFiles(fileList) {
const dropZone = document.getElementById("dropZone");
dropZone.classList.add("scanning");
document.getElementById("statEngineStatus").textContent = "SCANNING & PARSING...";
for (const file of fileList) {
let extractedText = "";
if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
extractedText = await extractTextFromPdfBlob(file);
}
if (!extractedText) {
extractedText = `Document: ${file.name}\nInvoice Date: ${new Date().toLocaleDateString()}`;
}
const item = computeInvoiceDetails(extractedText, file.name, file);
appState.invoices.push(item);
}
dropZone.classList.remove("scanning");
document.getElementById("statEngineStatus").textContent = "READY // LOCAL OCR";
if (appState.invoices.length > 0) {
renderInspector(appState.invoices[appState.invoices.length - 1]);
}
renderQueueTable();
renderFolderTree();
}
async function runEmbeddedTestScan() {
if (!requireSaveLocation("testRun")) return;
const dropZone = document.getElementById("dropZone");
dropZone.classList.add("scanning");
document.getElementById("statEngineStatus").textContent = "LOADING TEST SCAN...";
const customTestName = localStorage.getItem("uni_dining_custom_test_name");
const customTestB64 = localStorage.getItem("uni_dining_custom_test_b64");
const isNativeApp = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge;
if (isNativeApp) {
window.webkit.messageHandlers.nativeBridge.postMessage({ action: "loadEmbeddedTester" });
} else if (customTestB64) {
try {
let text = localStorage.getItem("uni_dining_custom_test_text");
const binary = atob(customTestB64);
const bytes = new Uint8Array(binary.length);
for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
const blob = new Blob([bytes], { type: "application/pdf" });
if (!text) {
text = await extractTextFromPdfBlob(blob);
}
const item = computeInvoiceDetails(text || "US Foods\nUS CHEMI\nOrder Date: 6/13/29\nInvoice Date: 10/5/2026\nCompleted: 7/12/24", customTestName || "custom_test.pdf", blob);
appState.invoices.push(item);
dropZone.classList.remove("scanning");
document.getElementById("statEngineStatus").textContent = "READY // CUSTOM TEST";
renderInspector(item);
renderQueueTable();
renderFolderTree();
updateTelemetryHUD();
document.getElementById("statusMain").textContent = `Loaded custom test scan → '${item.formattedFilename}'`;
} catch (err) {
console.warn("Could not load custom test file in browser:", err);
}
} else {
try {
const response = await fetch("sample_tester.pdf");
const blob = await response.blob();
const text = await extractTextFromPdfBlob(blob);
const item = computeInvoiceDetails(text || "US Foods\nUS CHEMI\nOrder Date: 6/13/29\nInvoice Date: 10/5/2026\nCompleted: 7/12/24", "sample_tester.pdf", blob);
appState.invoices.push(item);
dropZone.classList.remove("scanning");
document.getElementById("statEngineStatus").textContent = "READY // LOCAL OCR";
renderInspector(item);
renderQueueTable();
renderFolderTree();
updateTelemetryHUD();
document.getElementById("statusMain").textContent = `Loaded test scan → '${item.formattedFilename}' (${item.monthStr} / ${item.interval})`;
} catch (e) {
console.warn("Could not fetch sample_tester.pdf:", e);
const fallbackText = "US Foods\nUS CHEMI\nOrder Date: 6/13/29\nInvoice Date: 10/5/2026\nCompleted: 7/12/24";
const item = computeInvoiceDetails(fallbackText, "sample_tester.pdf", null);
appState.invoices.push(item);
dropZone.classList.remove("scanning");
renderInspector(item);
renderQueueTable();
renderFolderTree();
updateTelemetryHUD();
}
}
}
window.onNativeTesterLoaded = function(filename, diskPath, b64Text) {
let text = "";
try {
const binary = atob(b64Text);
const bytes = new Uint8Array(binary.length);
for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
text = new TextDecoder("utf-8").decode(bytes);
} catch (e) {
text = atob(b64Text);
}
if (!text || text.trim().length === 0) {
text = "US Foods\nUS CHEMI\nOrder Date: 6/13/29\nInvoice Date: 10/5/2026\nCompleted: 7/12/24";
}
const item = computeInvoiceDetails(text, filename, null);
item.originalPath = diskPath;
appState.invoices.push(item);
const dropZone = document.getElementById("dropZone");
dropZone.classList.remove("scanning");
document.getElementById("statEngineStatus").textContent = "READY // NATIVE ENGINE";
renderInspector(item);
renderQueueTable();
renderFolderTree();
updateTelemetryHUD();
document.getElementById("statusMain").textContent = `Loaded test scan → '${item.formattedFilename}' (${item.monthStr} / ${item.interval})`;
};
async function executeBatchExport() {
if (appState.invoices.length === 0) {
alert("No invoices queued. Please open or drop invoices first!");
return;
}
const modal = document.getElementById("exportModal");
const fill = document.getElementById("modalProgressFill");
const pct = document.getElementById("modalProgressPct");
const line1 = document.getElementById("modalLine1");
const line2 = document.getElementById("modalLine2");
const line3 = document.getElementById("modalLine3");
const modalActions = document.getElementById("modalActions");
modal.style.display = "flex";
modalActions.style.display = "none";
fill.style.width = "0%";
pct.textContent = "0% COMPLETE";
const total = appState.invoices.length;
const isNativeApp = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge;
const autoOpen = document.getElementById("chkAutoOpenFolder").checked;
line1.textContent = `PREPARING ${total} INVOICES FOR DESTINATION ROUTING...`;
const exportPayload = [];
for (let i = 0; i < total; i++) {
const inv = appState.invoices[i];
const progress = Math.round(((i + 1) / total) * 100);
line2.textContent = `ROUTING: ${inv.formattedFilename}`;
line3.textContent = `TARGET: ${inv.targetSubPath}`;
fill.style.width = `${progress}%`;
pct.textContent = `${progress}% COMPLETE`;
let b64Data = null;
if (inv.fileBlob) {
try {
const buf = await inv.fileBlob.arrayBuffer();
const bytes = new Uint8Array(buf);
let binary = "";
for (let b = 0; b < bytes.byteLength; b++) {
binary += String.fromCharCode(bytes[b]);
}
b64Data = btoa(binary);
} catch (err) {
console.warn("Could not encode file blob to base64:", err);
}
}
exportPayload.push({
originalFilename: inv.originalFileName,
destSubPath: inv.targetSubPath,
b64Data: b64Data
});
await new Promise(r => setTimeout(r, 60));
}
if (exportPayload.length === 0 && isNativeApp) {
line1.textContent = "⚠ NO INVOICES QUEUED";
line2.textContent = "Could not find invoices to export.";
line3.textContent = "Please use 'Open Invoices', 'Test Run', or drop a file.";
modalActions.style.display = "flex";
return;
}
line1.textContent = `COPYING ${exportPayload.length} ORIGINAL FILES TO DESTINATION...`;
line2.textContent = "Direct OS file copy (byte-for-byte, untouched)";
if (isNativeApp) {
window.webkit.messageHandlers.nativeBridge.postMessage({
action: "copyAndRenameFiles",
destination: appState.saveLocation,
files: exportPayload,
autoOpen: autoOpen
});
} else {
if (typeof JSZip !== "undefined") {
const zip = new JSZip();
const root = zip.folder("Dining_Invoices_Sorted");
for (const inv of appState.invoices) {
if (!inv.fileBlob) continue;
const subFolder = inv.targetSubPath.substring(0, inv.targetSubPath.lastIndexOf('/'));
const folder = root.folder(subFolder);
const buf = await inv.fileBlob.arrayBuffer();
folder.file(inv.formattedFilename, buf);
}
const blob = await zip.generateAsync({ type: "blob" });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url;
a.download = `Sorted_Invoices_${new Date().toISOString().split('T')[0]}.zip`;
document.body.appendChild(a);
a.click();
document.body.removeChild(a);
}
finishExportUI(appState.invoices.length, appState.invoices.length, 0, 0);
}
}
function finishExportUI(copied, total, duplicates = 0, collisions = 0) {
const line1 = document.getElementById("modalLine1");
const line2 = document.getElementById("modalLine2");
const line3 = document.getElementById("modalLine3");
const fill = document.getElementById("modalProgressFill");
const pct = document.getElementById("modalProgressPct");
const modalActions = document.getElementById("modalActions");
fill.style.width = "100%";
pct.textContent = "100% COMPLETE";
let detailNote = "";
if (duplicates > 0) detailNote += ` • ${duplicates} duplicate(s) refreshed`;
if (collisions > 0) detailNote += ` • ${collisions} collision(s) versioned`;
line1.textContent = `✨ EXPORT COMPLETE! (${copied}/${total} files sorted)`;
line2.textContent = `ALL FILES ORGANIZED UNDER:${detailNote}`;
line3.textContent = appState.saveLocation;
modalActions.style.display = "flex";
document.getElementById("statusMain").textContent = `Export complete! ${copied} files copied to ${appState.saveLocation}${detailNote}`;
}
window.onNativeExportComplete = function(destFolder, copied, total, duplicates = 0, collisions = 0) {
appState.saveLocation = destFolder;
document.getElementById("txtSaveLocation").value = destFolder;
finishExportUI(copied, total, duplicates, collisions);
};
window.onNativeFilePaths = function(entries) {
for (const entry of entries) {
let extracted = "";
if (entry.textB64) {
try {
const binary = atob(entry.textB64);
const bytes = new Uint8Array(binary.length);
for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
extracted = new TextDecoder("utf-8").decode(bytes);
} catch (e) {
extracted = atob(entry.textB64);
}
}
for (const inv of appState.invoices) {
if (inv.originalFileName === entry.name) {
inv.originalPath = entry.path;
if (extracted && extracted.trim().length > 5) {
const recomputed = computeInvoiceDetails(extracted, inv.originalFileName, inv.fileBlob);
recomputed.originalPath = entry.path;
Object.assign(inv, recomputed);
}
}
}
}
renderQueueTable();
renderFolderTree();
if (appState.invoices.length > 0) {
renderInspector(appState.invoices[appState.invoices.length - 1]);
}
};
window.onDirectorySelected = function(selectedPath) {
appState.saveLocation = selectedPath;
document.getElementById("txtSaveLocation").value = selectedPath;
document.getElementById("treeRootLabel").textContent = `Destination Folder: ${selectedPath}`;
document.getElementById("statusMain").textContent = `Save location set: ${selectedPath}`;
appState.invoices.forEach(inv => {
inv.targetPath = `${appState.saveLocation}/${inv.targetSubPath}`;
});
if (appState.selectedInvoice) {
renderInspector(appState.selectedInvoice);
}
const settingsInput = document.getElementById("settingsDefaultPath");
if (settingsInput && !settingsInput.value) {
settingsInput.placeholder = `Current: ${selectedPath} (Click 'Set Current as Default' to save)`;
}
if (pendingActionAfterSaveLocation === "openFiles") {
pendingActionAfterSaveLocation = null;
document.getElementById("fileInput").click();
} else if (pendingActionAfterSaveLocation === "testRun") {
pendingActionAfterSaveLocation = null;
runEmbeddedTestScan();
} else {
pendingActionAfterSaveLocation = null;
}
};
function requireSaveLocation(actionType) {
if (!appState.saveLocation) {
pendingActionAfterSaveLocation = actionType;
alert("Please select your save location folder first.");
if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
window.webkit.messageHandlers.nativeBridge.postMessage({ action: "selectDirectory" });
} else {
const p = prompt("Enter destination folder path where sorted invoices will be saved:");
if (p) window.onDirectorySelected(p);
}
return false;
}
return true;
}
function loadDefaultSaveLocation() {
const saved = localStorage.getItem("uni_dining_default_save_location");
if (saved) {
appState.saveLocation = saved;
document.getElementById("txtSaveLocation").value = saved;
document.getElementById("treeRootLabel").textContent = `Destination Folder: ${saved}`;
if (document.getElementById("settingsDefaultPath")) {
document.getElementById("settingsDefaultPath").value = saved;
document.getElementById("settingsDefaultStatus").textContent = "Default save location loaded.";
}
}
}
function setDefaultSaveLocation() {
if (!appState.saveLocation) {
alert("No save location is currently selected. Please click 'Browse...' to select one first.");
return;
}
localStorage.setItem("uni_dining_default_save_location", appState.saveLocation);
if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
window.webkit.messageHandlers.nativeBridge.postMessage({
action: "saveDefaultDirectory",
path: appState.saveLocation
});
}
document.getElementById("settingsDefaultPath").value = appState.saveLocation;
document.getElementById("settingsDefaultStatus").textContent = `✓ Default saved: ${appState.saveLocation}`;
}
function clearDefaultSaveLocation() {
localStorage.removeItem("uni_dining_default_save_location");
if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
window.webkit.messageHandlers.nativeBridge.postMessage({
action: "clearDefaultDirectory"
});
}
document.getElementById("settingsDefaultPath").value = "";
document.getElementById("settingsDefaultStatus").textContent = "Default cleared. You will be prompted to select a save location on launch.";
}
function loadCustomTesterSettings() {
const savedName = localStorage.getItem("uni_dining_custom_test_name");
const input = document.getElementById("settingsCustomTestPath");
const status = document.getElementById("settingsCustomTestStatus");
if (savedName && input) {
input.value = savedName;
if (status) status.textContent = `✓ Active custom test file: ${savedName}`;
} else if (input) {
input.value = "";
if (status) status.textContent = "Using default embedded sample invoice (US Foods).";
}
}
function applyTheme(themeMode, isSystemSync = false) {
const isDark = (themeMode === "dark");
document.body.classList.toggle("theme-dark", isDark);
const btnLight = document.getElementById("btnThemeLight");
const btnDark = document.getElementById("btnThemeDark");
const chkSystem = document.getElementById("chkMatchSystemTheme");
const statusNote = document.getElementById("themeStatusNote");
if (btnLight && btnDark) {
if (isDark) {
btnDark.classList.add("win-btn-accent");
btnLight.classList.remove("win-btn-accent");
} else {
btnLight.classList.add("win-btn-accent");
btnDark.classList.remove("win-btn-accent");
}
}
if (statusNote) {
if (chkSystem && chkSystem.checked) {
statusNote.textContent = `Matching device system appearance (Active: ${isDark ? 'Dark Mode' : 'Light Mode'}).`;
} else {
statusNote.textContent = `Manual override active: ${isDark ? 'Dark Mode' : 'Light Mode'}.`;
}
}
}
function initTheme() {
const savedSetting = localStorage.getItem("uni_dining_theme_mode") || "system";
const chkSystem = document.getElementById("chkMatchSystemTheme");
if (savedSetting === "system") {
if (chkSystem) chkSystem.checked = true;
const systemDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
applyTheme(systemDark ? "dark" : "light", true);
} else {
if (chkSystem) chkSystem.checked = false;
applyTheme(savedSetting, false);
}
if (window.matchMedia) {
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
const chk = document.getElementById("chkMatchSystemTheme");
if (chk && chk.checked) {
applyTheme(e.matches ? "dark" : "light", true);
}
});
}
}
function applyTabStyle(style) {
document.body.classList.remove("tabs-icons-only", "tabs-full-labels", "tabs-auto-condense");
if (style === "icons") {
document.body.classList.add("tabs-icons-only");
} else if (style === "full") {
document.body.classList.add("tabs-full-labels");
} else {
document.body.classList.add("tabs-auto-condense");
}
const sel = document.getElementById("selTabNavStyle");
if (sel) sel.value = style;
}
function initTabStyle() {
const savedStyle = localStorage.getItem("uni_dining_tab_style") || "auto";
applyTabStyle(savedStyle);
const sel = document.getElementById("selTabNavStyle");
const btnSave = document.getElementById("btnSaveTabStyle");
if (sel) sel.value = savedStyle;
if (btnSave) {
btnSave.addEventListener("click", () => {
const chosen = document.getElementById("selTabNavStyle").value;
localStorage.setItem("uni_dining_tab_style", chosen);
applyTabStyle(chosen);
const note = document.getElementById("tabStyleStatusNote");
if (note) note.textContent = `✓ Active tab layout: ${chosen.toUpperCase()}`;
alert(`✓ Tab display style updated: ${chosen.toUpperCase()}`);
});
}
}
const DEFAULT_BRANDING = {
institutionName: "University Dining",
departmentTitle: "Dining Services",
primaryColor: "#BA0C2F",
secondaryColor: "#A7B1B7"
};
let activeBranding = Object.assign({}, DEFAULT_BRANDING);
function adjustHexColor(hex, lum) {
hex = String(hex).replace(/[^0-9a-f]/gi, '');
if (hex.length < 6) {
hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
}
lum = lum || 0;
let rgb = "#", c, i;
for (i = 0; i < 3; i++) {
c = parseInt(hex.substr(i * 2, 2), 16);
c = Math.round(Math.min(Math.max(0, c + (c * lum)), 255)).toString(16);
rgb += ("00" + c).substr(c.length);
}
return rgb;
}
function applyBranding(cfg) {
activeBranding = Object.assign({}, DEFAULT_BRANDING, cfg);
const root = document.documentElement;
const primary = activeBranding.primaryColor || "#BA0C2F";
const secondary = activeBranding.secondaryColor || "#A7B1B7";
const primaryDark = adjustHexColor(primary, -0.35);
const primaryLight = adjustHexColor(primary, 0.3);
const primaryTint = adjustHexColor(primary, 0.85);
root.style.setProperty("--uni-primary", primary);
root.style.setProperty("--uni-primary-dark", primaryDark);
root.style.setProperty("--uni-primary-light", primaryLight);
root.style.setProperty("--uni-tint-bg", primaryTint);
root.style.setProperty("--uni-secondary", secondary);
root.style.setProperty("--uni-secondary-dark", adjustHexColor(secondary, -0.4));
root.style.setProperty("--uni-secondary-light", adjustHexColor(secondary, 0.35));
const splashBadge = document.getElementById("splashInstitutionBadge");
if (splashBadge) {
splashBadge.textContent = (activeBranding.institutionName || "UNIVERSITY").toUpperCase();
}
const splashCampus = document.getElementById("splashCopyrightCampus");
if (splashCampus) {
splashCampus.textContent = `${activeBranding.institutionName} ${activeBranding.departmentTitle}`.trim();
}
if (activeBranding.institutionName) {
const instClean = activeBranding.institutionName.toLowerCase();
const deptClean = (activeBranding.departmentTitle || "").toLowerCase();
const instWords = instClean.split(/\s+/).filter(w => w.length > 2 && w !== "the" && w !== "and" && w !== "for");
[instClean, deptClean, ...instWords].forEach(term => {
if (term && !activeBuyerExclusions.includes(term)) {
activeBuyerExclusions.push(term);
}
});
}
}
function initBranding() {
let saved = null;
try {
const stored = localStorage.getItem("uni_dining_branding_config");
if (stored) saved = JSON.parse(stored);
} catch (e) {}
const cfg = saved || DEFAULT_BRANDING;
applyBranding(cfg);
const instInput = document.getElementById("cfgInstitutionName");
const deptInput = document.getElementById("cfgDepartmentTitle");
const priColor = document.getElementById("cfgColorPrimary");
const priHex = document.getElementById("cfgColorPrimaryHex");
const secColor = document.getElementById("cfgColorSecondary");
const secHex = document.getElementById("cfgColorSecondaryHex");
if (instInput) instInput.value = cfg.institutionName || DEFAULT_BRANDING.institutionName;
if (deptInput) deptInput.value = cfg.departmentTitle || DEFAULT_BRANDING.departmentTitle;
if (priColor) priColor.value = cfg.primaryColor || DEFAULT_BRANDING.primaryColor;
if (priHex) priHex.value = cfg.primaryColor || DEFAULT_BRANDING.primaryColor;
if (secColor) secColor.value = cfg.secondaryColor || DEFAULT_BRANDING.secondaryColor;
if (secHex) secHex.value = cfg.secondaryColor || DEFAULT_BRANDING.secondaryColor;
}
window.onNativeDefaultSaveLocation = function(savedPath) {
if (savedPath && savedPath.length > 0) {
appState.saveLocation = savedPath;
document.getElementById("txtSaveLocation").value = savedPath;
document.getElementById("treeRootLabel").textContent = `Destination Folder: ${savedPath}`;
document.getElementById("statusMain").textContent = `Ready. Save location: ${savedPath}`;
const settingsInput = document.getElementById("settingsDefaultPath");
if (settingsInput) {
settingsInput.value = savedPath;
document.getElementById("settingsDefaultStatus").textContent = "Default save location loaded.";
}
}
};
document.addEventListener("DOMContentLoaded", () => {
const splash = document.getElementById("splashScreen");
const splashBar = document.getElementById("splashProgressBar");
const splashStatus = document.getElementById("splashStatusText");
const splashMatrix = document.getElementById("splashMatrixText");
let splashDismissed = false;
const dismissSplash = () => {
if (splashDismissed || !splash) return;
splashDismissed = true;
splash.classList.add("fade-out");
setTimeout(() => {
if (splash.parentNode) splash.parentNode.removeChild(splash);
}, 450);
};
if (splash) {
splash.addEventListener("click", dismissSplash);
window.addEventListener("keydown", dismissSplash, { once: true });
setTimeout(() => {
if (splashBar) splashBar.style.width = "25%";
if (splashStatus) splashStatus.textContent = "OPTICAL OCR ENGINE CALIBRATING...";
if (splashMatrix) splashMatrix.textContent = "OPTICAL MATRIX: ACTIVE";
}, 500);
setTimeout(() => {
if (splashBar) splashBar.style.width = "55%";
if (splashStatus) splashStatus.textContent = "LOADING SORT & CLASSIFICATION RULES...";
if (splashMatrix) splashMatrix.textContent = "ANALYZING: INVOICE DATA";
}, 1300);
setTimeout(() => {
if (splashBar) splashBar.style.width = "80%";
if (splashStatus) splashStatus.textContent = "DESTINATION STORAGE CONNECTED...";
if (splashMatrix) splashMatrix.textContent = "PARSING: DATES & CONFIDENCE";
}, 2100);
setTimeout(() => {
if (splashBar) splashBar.style.width = "100%";
if (splashStatus) splashStatus.textContent = "SYSTEM READY • WELCOME TO UNIVERSITY DINING";
if (splashMatrix) splashMatrix.textContent = "SORT ENGINE ONLINE";
}, 2700);
setTimeout(dismissSplash, 3200);
}
const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const vendorKeyFileInput = document.getElementById("vendorKeyFileInput");
const chkAutoOpen = document.getElementById("chkAutoOpenFolder");
const savedKey = localStorage.getItem("uni_dining_vendor_key");
if (savedKey) {
document.getElementById("txtVendorKey").value = savedKey;
}
appState.customVendorRules = parseVendorKeyText(document.getElementById("txtVendorKey").value);
const savedAutoOpen = localStorage.getItem("uni_dining_auto_open");
if (savedAutoOpen !== null) {
chkAutoOpen.checked = (savedAutoOpen === "true");
}
chkAutoOpen.addEventListener("change", () => {
localStorage.setItem("uni_dining_auto_open", chkAutoOpen.checked);
});
loadDefaultSaveLocation();
loadProfiles();
const activeProfile = getActiveProfile();
if (activeProfile) {
activeBuyerExclusions = [...(activeProfile.buyerExclusions || DEFAULT_BUYER_EXCLUSIONS)];
activeDateIntervals = JSON.parse(JSON.stringify(activeProfile.dateIntervals || DEFAULT_DATE_INTERVALS));
appState.customVendorRules = parseVendorKeyText(activeProfile.vendorKey || '');
const txtVK = document.getElementById('txtVendorKey');
if (txtVK && activeProfile.vendorKey) txtVK.value = activeProfile.vendorKey;
}
renderProfileBadge();
renderProfilesTab();
document.getElementById("btnOpenFiles").addEventListener("click", () => {
if (!requireSaveLocation("openFiles")) return;
fileInput.click();
});
document.getElementById("btnTestRun").addEventListener("click", () => {
if (!requireSaveLocation("testRun")) return;
runEmbeddedTestScan();
});
dropZone.addEventListener("click", () => {
if (!requireSaveLocation("openFiles")) return;
fileInput.click();
});
fileInput.addEventListener("change", (e) => {
if (e.target.files && e.target.files.length > 0) {
processFiles(Array.from(e.target.files));
fileInput.value = "";
}
});
dropZone.addEventListener("dragover", (e) => {
e.preventDefault();
dropZone.classList.add("dragover");
});
dropZone.addEventListener("dragleave", () => {
dropZone.classList.remove("dragover");
});
dropZone.addEventListener("drop", (e) => {
e.preventDefault();
dropZone.classList.remove("dragover");
if (!requireSaveLocation("dropFiles")) return;
if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
processFiles(Array.from(e.dataTransfer.files));
}
});
document.getElementById("btnBatchExport").addEventListener("click", () => {
if (!requireSaveLocation("export")) return;
executeBatchExport();
});
document.getElementById("btnClearAll").addEventListener("click", () => {
appState.invoices = [];
appState.selectedInvoice = null;
renderQueueTable();
renderFolderTree();
updateTelemetryHUD();
document.getElementById("rawOcrConsole").textContent = "// Workspace cleared. Ready for new scans.";
});
document.getElementById("btnChooseSaveLocation").addEventListener("click", () => {
if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
window.webkit.messageHandlers.nativeBridge.postMessage({ action: "selectDirectory" });
} else {
const p = prompt("Enter destination folder path:", appState.saveLocation);
if (p) window.onDirectorySelected(p);
}
});
document.getElementById("btnGoToFolder").addEventListener("click", () => {
if (!appState.saveLocation) {
alert("No save location set yet.");
return;
}
if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
window.webkit.messageHandlers.nativeBridge.postMessage({
action: "openFolderInFinder",
path: appState.saveLocation
});
} else {
alert(`Saved location is: ${appState.saveLocation}`);
}
});
document.getElementById("modalBtnClose").addEventListener("click", () => {
document.getElementById("exportModal").style.display = "none";
});
document.getElementById("modalBtnOpenFolder").addEventListener("click", () => {
document.getElementById("exportModal").style.display = "none";
document.getElementById("btnGoToFolder").click();
});
document.getElementById("btnSaveVendorKey").addEventListener("click", reapplyVendorKeyToQueue);
document.getElementById("btnResetVendorKey").addEventListener("click", () => {
confirmTwoStep(
"Reset vendor alias mappings back to default university keys?",
"CONFIRM RESET: All custom vendor mappings will be replaced with defaults. Proceed?",
() => {
document.getElementById("txtVendorKey").value =
`Brandt Meat Company = Northern Haserot
Brandt = Northern Haserot
Brandt Meats = Northern Haserot
Northern Haserot = Northern Haserot
Coca-Cola = Coke
Coca Cola = Coke
Coke = Coke
US Foods (CHEMI) = US Chemical
US Foods (PAPE) = US Paper
US Chemical = US Chemical
US Paper = US Paper
US Foods = US Foods`;
reapplyVendorKeyToQueue();
alert("✓ Reset vendor mappings to default aliases.");
}
);
});
document.getElementById("btnUploadKeyFile").addEventListener("click", () => vendorKeyFileInput.click());
vendorKeyFileInput.addEventListener("change", (e) => {
if (e.target.files && e.target.files.length > 0) {
const file = e.target.files[0];
const reader = new FileReader();
reader.onload = (evt) => {
document.getElementById("txtVendorKey").value = evt.target.result;
reapplyVendorKeyToQueue();
alert(`Loaded vendor key from '${file.name}'!`);
};
reader.readAsText(file);
vendorKeyFileInput.value = "";
}
});
loadBuyerExclusions();
document.getElementById("btnSaveBuyerExclusions").addEventListener("click", reapplyBuyerExclusionsToQueue);
document.getElementById("btnResetBuyerExclusions").addEventListener("click", () => {
confirmTwoStep(
"Reset buyer exclusions to default university keywords?",
"CONFIRM RESET: All custom buyer exclusions will be replaced with defaults. Proceed?",
() => {
resetBuyerExclusions();
alert("✓ Reset buyer exclusions to default keywords.");
}
);
});
const buyerExclusionsFileInput = document.getElementById("buyerExclusionsFileInput");
if (buyerExclusionsFileInput) {
document.getElementById("btnUploadBuyerExclusions").addEventListener("click", () => buyerExclusionsFileInput.click());
buyerExclusionsFileInput.addEventListener("change", (e) => {
if (e.target.files && e.target.files.length > 0) {
const file = e.target.files[0];
const reader = new FileReader();
reader.onload = (evt) => {
document.getElementById("txtBuyerExclusions").value = evt.target.result;
reapplyBuyerExclusionsToQueue();
alert(`Loaded buyer exclusions from '${file.name}'!`);
};
reader.readAsText(file);
buyerExclusionsFileInput.value = "";
}
});
}
loadIntervals();
const selIntervalPreset = document.getElementById("selIntervalPreset");
const txtCustomIntervals = document.getElementById("txtCustomIntervals");
if (selIntervalPreset && txtCustomIntervals) {
selIntervalPreset.addEventListener("change", () => {
const val = selIntervalPreset.value;
if (INTERVAL_PRESETS[val]) {
txtCustomIntervals.value = INTERVAL_PRESETS[val];
}
});
}
document.getElementById("btnSaveIntervals").addEventListener("click", reapplyIntervalsToQueue);
document.getElementById("btnResetIntervals").addEventListener("click", () => {
confirmTwoStep(
"Reset date intervals to default 7-day structure?",
"CONFIRM RESET: Monthly intervals will reset to 1-7, 8-14, 15-21, 22-28, 29-31. Proceed?",
() => {
resetIntervals();
alert("✓ Reset monthly intervals to default 7-day structure.");
}
);
});
document.getElementById("btnSetDefaultSaveLocation").addEventListener("click", setDefaultSaveLocation);
document.getElementById("btnClearDefaultSaveLocation").addEventListener("click", () => {
confirmTwoStep(
"Clear saved default save location?",
"CONFIRM CLEAR: The app will no longer pre-load this destination on startup. Proceed?",
() => {
clearDefaultSaveLocation();
}
);
});
loadCustomTesterSettings();
const customTestInput = document.getElementById("customTestFileInput");
document.getElementById("btnUploadCustomTester").addEventListener("click", () => customTestInput.click());
customTestInput.addEventListener("change", async (e) => {
if (e.target.files && e.target.files.length > 0) {
const file = e.target.files[0];
const status = document.getElementById("settingsCustomTestStatus");
if (status) status.textContent = `Reading & processing ${file.name}...`;
const reader = new FileReader();
reader.onload = async (evt) => {
const b64Data = evt.target.result.split(',')[1];
let extractedText = "";
try {
extractedText = await extractTextFromPdfBlob(file);
} catch (err) {
console.warn("Could not extract text from custom test file:", err);
}
localStorage.setItem("uni_dining_custom_test_name", file.name);
localStorage.setItem("uni_dining_custom_test_b64", b64Data);
localStorage.setItem("uni_dining_custom_test_text", extractedText || "");
if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
window.webkit.messageHandlers.nativeBridge.postMessage({
action: "saveCustomTester",
filename: file.name,
b64Data: b64Data
});
}
loadCustomTesterSettings();
alert(`✓ Custom test invoice '${file.name}' is now active for Test Runs!`);
};
reader.readAsDataURL(file);
customTestInput.value = "";
}
});
document.getElementById("btnResetCustomTester").addEventListener("click", () => {
confirmTwoStep(
"Reset custom test invoice back to default embedded sample invoice?",
"CONFIRM RESET: Custom test sample will be removed and default sample invoice will be restored. Proceed?",
() => {
localStorage.removeItem("uni_dining_custom_test_name");
localStorage.removeItem("uni_dining_custom_test_b64");
localStorage.removeItem("uni_dining_custom_test_text");
if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
window.webkit.messageHandlers.nativeBridge.postMessage({
action: "clearCustomTester"
});
}
loadCustomTesterSettings();
alert("✓ Test file reset to default embedded sample invoice (US Foods).");
}
);
});
initTheme();
const chkMatchSystem = document.getElementById("chkMatchSystemTheme");
const btnLight = document.getElementById("btnThemeLight");
const btnDark = document.getElementById("btnThemeDark");
if (chkMatchSystem) {
chkMatchSystem.addEventListener("change", () => {
if (chkMatchSystem.checked) {
localStorage.setItem("uni_dining_theme_mode", "system");
const systemDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
applyTheme(systemDark ? "dark" : "light", true);
} else {
const currentDark = document.body.classList.contains("theme-dark");
localStorage.setItem("uni_dining_theme_mode", currentDark ? "dark" : "light");
applyTheme(currentDark ? "dark" : "light", false);
}
});
}
if (btnLight) {
btnLight.addEventListener("click", () => {
if (chkMatchSystem) chkMatchSystem.checked = false;
localStorage.setItem("uni_dining_theme_mode", "light");
applyTheme("light", false);
});
}
if (btnDark) {
btnDark.addEventListener("click", () => {
if (chkMatchSystem) chkMatchSystem.checked = false;
localStorage.setItem("uni_dining_theme_mode", "dark");
applyTheme("dark", false);
});
}
initBranding();
const priColor = document.getElementById("cfgColorPrimary");
const priHex = document.getElementById("cfgColorPrimaryHex");
const secColor = document.getElementById("cfgColorSecondary");
const secHex = document.getElementById("cfgColorSecondaryHex");
if (priColor && priHex) {
priColor.addEventListener("input", () => priHex.value = priColor.value);
priHex.addEventListener("input", () => {
if (/^#[0-9A-Fa-f]{6}$/.test(priHex.value)) priColor.value = priHex.value;
});
}
if (secColor && secHex) {
secColor.addEventListener("input", () => secHex.value = secColor.value);
secHex.addEventListener("input", () => {
if (/^#[0-9A-Fa-f]{6}$/.test(secHex.value)) secColor.value = secHex.value;
});
}
const btnSaveBrand = document.getElementById("btnSaveBranding");
if (btnSaveBrand) {
btnSaveBrand.addEventListener("click", () => {
const newCfg = {
institutionName: document.getElementById("cfgInstitutionName").value.trim() || DEFAULT_BRANDING.institutionName,
departmentTitle: document.getElementById("cfgDepartmentTitle").value.trim() || DEFAULT_BRANDING.departmentTitle,
primaryColor: document.getElementById("cfgColorPrimaryHex").value.trim() || DEFAULT_BRANDING.primaryColor,
secondaryColor: document.getElementById("cfgColorSecondaryHex").value.trim() || DEFAULT_BRANDING.secondaryColor
};
localStorage.setItem("uni_dining_branding_config", JSON.stringify(newCfg));
applyBranding(newCfg);
const status = document.getElementById("cfgBrandingStatus");
if (status) status.textContent = `✓ Branding saved: ${newCfg.institutionName} colors active!`;
alert(`✓ Applied custom branding for ${newCfg.institutionName}!`);
});
}
const btnResetBrand = document.getElementById("btnResetBranding");
if (btnResetBrand) {
btnResetBrand.addEventListener("click", () => {
confirmTwoStep(
"Reset university branding & colors to default (University Dining)?",
"CONFIRM RESET: Institution name and school colors will reset to default scarlet & gray. Proceed?",
() => {
localStorage.removeItem("uni_dining_branding_config");
applyBranding(DEFAULT_BRANDING);
initBranding();
const status = document.getElementById("cfgBrandingStatus");
if (status) status.textContent = "✓ Reset to default (University Dining) colors.";
alert("✓ Branding reset to default (University Dining) colors.");
}
);
});
}
const btnMasterReset = document.getElementById("btnMasterResetAll");
if (btnMasterReset) {
btnMasterReset.addEventListener("click", () => {
confirmTwoStep(
"⚠️ MASTER FACTORY RESET:\n\nAre you sure you want to reset ALL settings, custom vendor keys, exclusions, intervals, branding, save locations, and custom profiles across this entire application?",
"⚠️ FINAL CONFIRMATION (Action is Permanent):\n\nAll custom configurations will be deleted and the application will be restored to fresh factory defaults. Are you absolutely certain?",
() => {
const keysToRemove = [
"uni_dining_profiles",
"uni_dining_active_profile",
"uni_dining_vendor_key",
"uni_dining_buyer_exclusions",
"uni_dining_intervals_config",
"uni_dining_default_save_location",
"uni_dining_custom_test_name",
"uni_dining_custom_test_b64",
"uni_dining_custom_test_text",
"uni_dining_theme_mode",
"uni_dining_branding_config",
"uni_dining_auto_open",
"uni_dining_tab_style"
];
keysToRemove.forEach(k => localStorage.removeItem(k));
if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeBridge) {
window.webkit.messageHandlers.nativeBridge.postMessage({ action: "clearDefaultDirectory" });
window.webkit.messageHandlers.nativeBridge.postMessage({ action: "clearCustomTester" });
}
allProfiles = JSON.parse(JSON.stringify(DEFAULT_PROFILES));
activeProfileId = allProfiles[0].id;
activeBuyerExclusions = [...DEFAULT_BUYER_EXCLUSIONS];
activeDateIntervals = JSON.parse(JSON.stringify(DEFAULT_DATE_INTERVALS));
appState.invoices = [];
appState.selectedInvoice = null;
appState.saveLocation = "";
applyBranding(DEFAULT_BRANDING);
initBranding();
applyTheme("system", true);
applyTabStyle("auto");
loadProfiles();
loadDefaultSaveLocation();
loadBuyerExclusions();
loadIntervals();
loadCustomTesterSettings();
const txtVK = document.getElementById("txtVendorKey");
if (txtVK) txtVK.value = DEFAULT_PROFILES[0].vendorKey;
appState.customVendorRules = parseVendorKeyText(txtVK ? txtVK.value : "");
const txtSave = document.getElementById("txtSaveLocation");
if (txtSave) txtSave.value = "";
const treeRoot = document.getElementById("treeRootLabel");
if (treeRoot) treeRoot.textContent = "Destination Folder: (Not Selected)";
renderQueueTable();
renderFolderTree();
renderProfileBadge();
renderProfilesTab();
updateTelemetryHUD();
alert("✨ MASTER FACTORY RESET COMPLETE!\n\nAll settings and profiles have been restored to clean defaults.");
}
);
});
}
initTabStyle();
const tabBtns = [
{ btn: "tabBtnQueue", content: "tabContentQueue" },
{ btn: "tabBtnTree", content: "tabContentTree" },
{ btn: "tabBtnRules", content: "tabContentRules" },
{ btn: "tabBtnProfiles", content: "tabContentProfiles" },
{ btn: "tabBtnSettings", content: "tabContentSettings" }
];
tabBtns.forEach(({ btn, content }) => {
document.getElementById(btn).addEventListener("click", () => {
tabBtns.forEach(t => {
document.getElementById(t.btn).classList.remove("active");
document.getElementById(t.content).classList.remove("active");
});
document.getElementById(btn).classList.add("active");
document.getElementById(content).classList.add("active");
});
});
const profileBadgeEl = document.getElementById("profileBadge");
if (profileBadgeEl) {
profileBadgeEl.style.cursor = "pointer";
profileBadgeEl.addEventListener("click", () => {
const tabBtn = document.getElementById("tabBtnProfiles");
if (tabBtn) tabBtn.click();
});
}
document.getElementById("statusMain").textContent = appState.saveLocation
? `Ready. Save location: ${appState.saveLocation}`
: "Select a save location to get started.";
});
