const STORAGE_KEY = "mirutl_api_settings";
const LEGACY_FIELDS = {
  service: "manga_translator_service",
  apiKey: "manga_translator_api_key",
  modelId: "manga_translator_model_id",
  endpointUrl: "manga_translator_endpoint",
  providerConfigs: "manga_translator_provider_configs",
} as const;

export interface ProviderPreset {
  apiKey: string;
  modelId: string;
  endpointUrl: string;
}

function defaultPreset(): ProviderPreset {
  return { apiKey: "", modelId: "", endpointUrl: "" };
}

function normalizePresets(value: unknown): Record<string, ProviderPreset> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([name, preset]) => {
    if (!preset || typeof preset !== "object" || Array.isArray(preset)) return [];
    const { apiKey, modelId, endpointUrl } = preset as Partial<ProviderPreset>;
    return [[name, {
      apiKey: typeof apiKey === "string" ? apiKey : "",
      modelId: typeof modelId === "string" ? modelId : "",
      endpointUrl: typeof endpointUrl === "string" ? endpointUrl : "",
    }]];
  }));
}

export function loadApiSettings(storage: Storage) {
  const stored = storage.getItem(STORAGE_KEY);
  if (stored) {
    try {
      const record = JSON.parse(stored);
      if (typeof record?.service === "string") {
        const service = record.service;
        const providerConfigs = normalizePresets(record.providerConfigs);
        return { service, ...(Object.hasOwn(providerConfigs, service) ? providerConfigs[service] : defaultPreset()), providerConfigs };
      }
    } catch {
      // Older settings are still available as a fallback.
    }
  }

  const service = storage.getItem(LEGACY_FIELDS.service) || "openrouter";
  const saved = {
    apiKey: storage.getItem(LEGACY_FIELDS.apiKey),
    modelId: storage.getItem(LEGACY_FIELDS.modelId),
    endpointUrl: storage.getItem(LEGACY_FIELDS.endpointUrl),
  };
  let providerConfigs: Record<string, ProviderPreset> = {};
  try {
    providerConfigs = normalizePresets(JSON.parse(storage.getItem(LEGACY_FIELDS.providerConfigs) || "null"));
  } catch {
    // Keep the active settings even if the old preset map cannot be parsed.
  }
  const preset = Object.hasOwn(providerConfigs, service) ? providerConfigs[service] : defaultPreset();
  const active = {
    apiKey: saved.apiKey ?? preset.apiKey,
    modelId: saved.modelId ?? preset.modelId,
    endpointUrl: saved.endpointUrl ?? preset.endpointUrl,
  };
  return { service, ...active, providerConfigs: { ...providerConfigs, [service]: active } };
}

export function saveApiSettings(
  storage: Storage,
  { service, apiKey, modelId, endpointUrl, providerConfigs }: ProviderPreset & {
    service: string;
    providerConfigs?: Record<string, ProviderPreset>;
  },
) {
  storage.setItem(STORAGE_KEY, JSON.stringify({
    service,
    providerConfigs: { ...providerConfigs, [service]: { apiKey, modelId, endpointUrl } },
  }));
  for (const key of Object.values(LEGACY_FIELDS)) storage.removeItem(key);
}
