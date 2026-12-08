/**
 * copy.ts — Terpusat seluruh teks UI (Copy Deck).
 * Sesuai masukan & revisi proyek SKTL Manga Translator.
 */

export const COPY = {
  header: {
    wordmark: "MiruTL Studio",
    subtitle: "Local AI Comic Translation Studio",
    statusChecking: "Memeriksa…",
    tooltipSettings: "Setelan & Konfigurasi",
    tooltipAbout: "Tentang MiruTL",
  },
  home: {
    title: "MiruTL Studio",
    subtitle: "Unggah halaman komik atau manga, otomatis diterjemahkan ke bahasa pilihanmu secara instan.",
    tabSingle: "Satu Halaman",
    tabBulk: "Banyak Halaman",
    dropzoneTitleSingle: "Letakkan 1 gambar komik di sini",
    dropzoneTitleBulk: "Letakkan beberapa gambar komik di sini",
    dropzoneSubtitleSingle: "klik untuk memilih 1 file gambar (JPG, PNG, WebP, BMP)",
    dropzoneSubtitleBulk: "klik untuk memilih beberapa file gambar sekaligus",
    dropzoneDragActive: "Lepaskan file di sini",
    btnChangeFile: "Tambah/Ganti gambar",
    btnRemoveFile: "Hapus",
    btnClearBatch: "Hapus Semua Antrean",
    labelSectionLang: "Pilihan Bahasa",
    labelSelectSource: "Bahasa Asal",
    labelSelectTarget: "Bahasa Tujuan",
    labelAdvancedOptions: "Pilihan Gaya Font",
    labelFontFamily: "Gaya font",
    fontAutoExplanation: "MiruTL akan memilihkan font yang paling sesuai dengan gaya komik.",
    btnPrimarySubmit: "Mulai Penerjemahan",
    btnPrimarySubmitBulk: "Terjemahkan Semua",
    helperDisabled: "Pilih minimal 1 gambar komik untuk memulai",
    fileRejected: "Format file tidak didukung. Gunakan JPG, PNG, WebP, atau BMP.",
  },
  process: {
    title: "Sedang Menerjemahkan Komik",
    subtitle: "Proses berjalan otomatis secara real-time. Kamu dapat memantau progresnya di bawah ini.",
    statusJobRunning: "diproses",
    statusStageDone: "selesai",
    statusStagePending: "menunggu",
    panelLogTitle: "Log Progres & Rincian",
    filterLogOptions: {
      all: "Semua Log",
      info: "Informasi Utama",
      error: "Kendala",
    },
    btnJumpLog: "Lompat ke Terbaru",
    btnCancel: "Batalkan Proses",
    dialogCancelTitle: "Batalkan Penerjemahan?",
    dialogCancelBody: "Proses penerjemahan yang sedang berjalan akan dihentikan dan data yang belum selesai akan dihapus.",
    dialogCancelConfirm: "Ya, Batalkan Sekarang",
    dialogCancelKeep: "Lanjutkan Proses",
  },
  errors: {
    ocrFailed: {
      title: "Ada Teks yang Tidak Terbaca",
      explanation: "Beberapa tulisan pada komik kurang jelas. Coba gunakan gambar dengan resolusi lebih tinggi.",
    },
    translateFailed: {
      title: "Penerjemahan Belum Berhasil",
      explanation: "Layanan API penerjemah tidak merespons. Periksa koneksi internet atau API Key kamu.",
    },
    apiKeyError: {
      title: "API Key Bermasalah",
      explanation: "Periksa kembali API Key kamu pada menu setelan, lalu coba lagi.",
    },
    backendDown: {
      title: "Aplikasi Belum Terhubung ke Server",
      explanation: "Server lokal MiruTL belum aktif. Pastikan backend server sedang berjalan.",
    },
    noTextFound: {
      title: "Tidak Ada Balon Percakapan Terdeteksi",
      explanation: "Gambar ini sepertinya tidak memiliki teks komik yang terdeteksi.",
    },
    generic: {
      title: "Proses Terhenti di Tengah Jalan",
      explanation: "Terjadi kendala tak terduga. Kamu dapat mencoba ulang tahap ini.",
    },
    btnRetryStage: "Coba Ulang Tahap Ini",
    btnCancelStage: "Batalkan",
  },
  result: {
    tabCompare: "Bandingkan",
    tabResult: "Hasil Terjemahan",
    tabBubbles: "Balon & Teks",
    labelSliderOriginal: "Komik Asli",
    labelSliderTranslated: "Hasil Terjemahan",
    toggleBubbles: "Tampilkan Kotak Balon",
    toggleText: "Tampilkan Teks Terjemahan",
    panelTranslationList: "Daftar & Edit Terjemahan",
    columnOriginal: "Teks Asli",
    columnTranslated: "Teks Terjemahan (Dapat Diedit)",
    btnDownload: "Unduh Gambar",
    btnDownloadBatch: "Unduh Semua (ZIP)",
    btnTranslateAnother: "Terjemahkan Komik Lain",
    linkLogDetails: "Lihat Log Progres",
    toastDownloadSuccess: "Gambar berhasil diunduh!",
    toastSaveEditedSuccess: "Teks terjemahan berhasil diperbarui!",
    zoomControls: {
      zoomOut: "Perkecil",
      zoomIn: "Perbesar",
      fit: "Paskan ke Layar",
    },
    emptyStateTitle: "Belum Ada Hasil Terjemahan",
    emptyStateBody: "Unggah gambar komik terlebih dahulu, hasil terjemahannya akan muncul di sini.",
    emptyStateAction: "Unggah Gambar Komik",
  },
  settings: {
    title: "Setelan & Konfigurasi",
    tabServices: "API Key & Model",
    tabAppearance: "Tampilan & Bahasa",
    tabDevice: "Performa Hardware",
    tabAbout: "Tentang MiruTL",

    // Appearance & Language
    labelAppLang: "Bahasa Antarmuka (UI)",
    appLangOptions: {
      id: "Bahasa Indonesia",
      en: "English",
    },

    labelTheme: "Tema Tampilan",
    themeOptions: {
      light: "Terang",
      dark: "Gelap",
      system: "Ikuti Sistem",
    },

    // Processing Device
    labelDeviceSelect: "Perangkat Pemroses (Device)",
    gpuNotDetected: "Kartu grafis tidak terdeteksi · akan menggunakan CPU",
    cpuWarningNote: "Menggunakan CPU, pemrosesan 1 halaman komik dapat memakan waktu lebih lama.",
    gpuDisabledTooltip: "Komputer ini belum memiliki kartu grafis yang didukung CUDA",

    // Custom Prompt
    labelCustomPrompt: "Instruksi Tambahan (Custom System Prompt)",
    placeholderCustomPrompt: "Contoh: Gunakan gaya bahasa santai/gaul untuk manga komedi, pertahankan nama jurus asli...",
    explanationCustomPrompt: "Instruksi ini akan disertakan saat AI menerjemahkan teks komik.",

    // Buttons & Toasts
    btnSaveSettings: "Simpan Perubahan",
    btnSavingSettings: "Menyimpan…",
    toastSaveSuccess: "Setelan berhasil disimpan!",
    toastUnsavedTitle: "Perubahan Belum Disimpan",
    toastUnsavedBody: "Setelan dikembalikan ke sebelumnya.",
    toastUnsavedAction: "Buka Kembali",

    // Services
    labelServiceSelect: "Layanan Penerjemah",
    serviceOptions: {
      openrouter: "OpenRouter",
      openai: "OpenAI",
      anthropic: "Anthropic",
      gemini: "Google Gemini",
      custom: "Endpoint Mandiri (Custom)",
    },
    labelApiKey: "API Key (Kunci Akses)",
    placeholderApiKey: "Tempel API Key di sini",
    explanationApiKey: "API Key disimpan aman secara lokal di perangkatmu.",
    labelModelId: "Model ID",
    explanationModelId: "Salin nama model dari penyedia layanan API pilihanmu.",
    labelEndpointUrl: "Alamat Service / Custom Endpoint",
    labelQuickSample: "Contoh Siap Pakai",
    btnTestKey: "Uji Koneksi API Key",
    testSuccess: "API Key Berfungsi",
    testFailed: "API Key Tidak Valid",
    needKeyGuide: "Belum punya API Key? Ikuti panduan singkat",

    // About MiruTL
    aboutTitle: "Tentang MiruTL Studio",
    aboutDesc: "MiruTL Studio adalah aplikasi desktop berkinerja tinggi untuk deteksi balon percakapan, pembersihan teks otomatis, terjemahan AI berkonteks tinggi, dan typesetting komik profesional secara lokal.",
    aboutVersion: "Versi 1.0.0 (Studio Edition)",
    githubLinkText: "Buka Repositori GitHub",
    landingPageText: "Kunjungi Situs Landing Page",
    githubUrl: "https://github.com/Jailbirdss/SKTL",
    landingUrl: "https://sktl-manga.com",
  },
  fonts: {
    label: "Gaya font",
    defaultOption: "Otomatis (Disarankan)",
    explanationAuto: "MiruTL akan memilihkan font yang paling sesuai dengan gaya komik.",
    groupDialog: "Untuk dialog umum",
    groupShout: "Untuk teriakan & efek aksi",
    groupClean: "Rapi & mudah dibaca",
    sampleText: "HALO! INI CONTOH TULISANNYA.",
  },
} as const;

export const FRIENDLY_LOG_MESSAGES: Record<string, string> = {
  detect_start: "Mendeteksi balon percakapan pada gambar komik...",
  detect_success: "Berhasil menemukan {count} balon percakapan!",
  ocr_start: "Membaca teks dari balon percakapan...",
  ocr_success: "Berhasil membaca seluruh teks percakapan!",
  translate_start: "Menerjemahkan teks dengan AI...",
  translate_success: "Terjemahan selesai dibuat!",
  inpaint_start: "Membersihkan teks asli dari latar belakang...",
  inpaint_success: "Gambar komik selesai dibersihkan!",
  render_start: "Menata & memasang teks terjemahan baru...",
  render_success: "Seluruh proses penerjemahan selesai dengan sempurna!",
};
