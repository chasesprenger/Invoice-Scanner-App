# 📋 University Dining - Invoice Scanner & Universal File Sorter

[![Platform](https://img.shields.io/badge/Platforms-macOS%20%7C%20Windows%20%7C%20Web-blue)]()
[![Privacy](https://img.shields.io/badge/Privacy-100%25%20On--Device%20Local-success)]()
[![License](https://img.shields.io/badge/License-Proprietary-red)]()

An automated, privacy-compliant file sorting engine and invoice scanner designed for university dining hall staff, administrative offices, and departments to eliminate manual file renaming, date extraction, and folder filing.

---

## 🌟 Key Features

* **3 Built-in Universal Starters (with Custom Profiles Engine)**:
  * 📄 **Dining Invoice Sorting**: `Year → Month → 7-Day Interval → Vendor` (`{YEAR}/{MONTH}/{INTERVAL}/{FILENAME}`)
  * 🎓 **Employee Training Documents**: `Training → Year → Month → 7-Day Interval → Employee Name` (`Training/{YEAR}/{MONTH}/{INTERVAL}/{VENDOR}/{FILENAME}`)
  * 📁 **General File Sorting**: `Year → Month → 7-Day Interval` (`{YEAR}/{MONTH}/{INTERVAL}/{FILENAME}`)
* **Custom Sorting Profiles**: Create, duplicate, and configure custom folder templates, filename patterns, vendor keys, exclusions, and interval rules.
* **100% Local & Privacy-Compliant**: All OCR and text extraction runs directly on your machine. Zero document data or student/financial records ever leave your computer or network.
* **Vintage Windows XP / University Retro Theme**: Nostalgic, clean retro styling with interactive HUD telemetry, recursive folder tree previews, and 2-step confirmation safety modals.
* **Cross-Platform Ready**: Run in any web browser, as a standalone native macOS `.app` (with Dock icon), or as a standalone Windows desktop app (with Taskbar pinning).

---

## 💻 How to Run & Install

### 🌐 Option 1: Web App (Zero Installation)
Open the web app in any modern browser (or launch `app/index.html` locally).
* Drop scans, PDF files, or folders directly into the queue.
* 100% client-side execution — works on any managed university computer.

---

### 🍏 Option 2: macOS Standalone Application
1. Download **`UniversityDining-InvoiceScanner-macOS.zip`** from the Releases page.
2. Unzip the file to get **`University Dining - Invoice Scanner & File Sorter.app`**.
3. Move it to your `/Applications` folder or Desktop, and double-click to open.
   > **Note on first launch (unsigned macOS build):** If macOS displays a Gatekeeper warning because the build is not Apple-notarized, **Right-click (or Control-click) the `.app` → Open → Open**, or allow it under **System Settings → Privacy & Security → Open Anyway**.
4. Drag to your macOS Dock for easy access!

---

### 🪟 Option 3: Windows Standalone Desktop Suite
1. Download **`UniversityDining-InvoiceScanner-Windows.zip`** from the Releases page.
2. Unzip the folder to your computer.
3. Double-click **`Create_Desktop_Shortcut_Windows.bat`** to create a Desktop Shortcut with custom icon.
4. Launch via the shortcut or double-click **`Launch_App_Windows.vbs`** (silent launch without command prompts).
5. Right-click the app on your Windows Taskbar and click **"Pin to taskbar"**!

---

## 📁 7-Day Accounting Interval Structure

The engine partitions monthly folders into standard 7-day intervals (customizable per profile):

```
Destination Directory (e.g. X:\Dining Invoices\)
 └── 2026/
      └── 08 - August/
           ├── 1-7/      (Files dated the 1st – 7th)
           ├── 8-14/     (Files dated the 8th – 14th)
           ├── 15-21/    (Files dated the 15th – 21st)
           │    └── US Foods 8.15.26.pdf
           ├── 22-28/    (Files dated the 22nd – 28th)
           └── 29-31/    (Files dated the 29th – end of month)
```

---

## 🛠️ Build From Source (Private Development)

```bash
# Build macOS Standalone App & Package Releases
./package_release_zip.sh
```

---

## 🔒 Institutional Governance & Compliance
* **Zero PCI Risk**: Dining hall and department invoices are B2B wholesale transactions billed via University Purchase Orders. They do not contain credit card PANs or CVVs.
* **Data Classification**: Standard operational invoices are classified as S2 (Internal) / S3 (Private) institutional records.
* **On-Device Redaction**: Includes built-in sanitization and pattern masking before parsing.

---

## 📄 License
Proprietary — All Rights Reserved.  
Unauthorized copying, redistribution, or modification of the underlying source code without permission is prohibited.
