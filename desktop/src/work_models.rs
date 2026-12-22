//! Models and keys for the lead agent: the picker's catalog and choices, and
//! Settings → AI. Keys cross this boundary only inbound; the frame sees
//! missing / set / valid / invalid, never a key.
use super::*;
use zephium_core::ids::ProfileId;
use zephium_core::work::model::{
    WorkModelEntry, WorkModelProvider, WorkModelReasoning, WorkModelRole,
};

#[derive(Clone, Copy, Debug, Serialize, Deserialize, specta::Type, Eq, PartialEq)]
#[serde(rename_all = "snake_case")]
pub(crate) enum WorkKeyStateV1 {
    Missing,
    Set,
    Valid,
    Invalid,
}

/// Why the last action did not do what was asked. Closed; no provider text.
#[derive(Clone, Copy, Debug, Serialize, Deserialize, specta::Type, Eq, PartialEq)]
#[serde(rename_all = "snake_case")]
pub(crate) enum WorkModelsFaultV1 {
    /// The provider refused the key.
    KeyRefused,
    /// The provider could not be reached.
    Unreachable,
    Billing,
    RateLimited,
    ProviderDown,
    Request,
    /// The Keychain refused.
    Keychain,
    /// The Keychain is waiting for the person to answer its prompt.
    KeychainWaiting,
    /// The request was malformed (an unknown model, a bad address).
    Invalid,
    /// Models are unavailable in this build or profile.
    Unavailable,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
pub(crate) struct WorkProviderStatusV1 {
    pub(crate) provider: WorkModelProvider,
    pub(crate) key: WorkKeyStateV1,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) fault: Option<WorkModelsFaultV1>,
    /// The OpenAI-compatible endpoint's base URL.
    pub(crate) base: Option<String>,
    /// Whether this endpoint normally expects the person's own API key
    /// (9Router does; Ollama and LM Studio do not). A missing key on a
    /// needs-key endpoint is not a usable setup.
    #[serde(default)]
    pub(crate) needs_key: bool,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, specta::Type)]
pub(crate) struct WorkModelRolesV1 {
    pub(crate) lead: Option<String>,
    pub(crate) page: Option<String>,
    pub(crate) light: Option<String>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, specta::Type)]
pub(crate) struct WorkCloudStatusV1 {
    pub(crate) signed_in: bool,
    pub(crate) plan: Option<String>,
    /// Hosted entries listed for this account but locked by its plan: shown
    /// to explain the plan, never choosable.
    pub(crate) locked: Vec<String>,
    /// The cheapest plan each locked entry needs, when the server states it.
    pub(crate) required: Vec<WorkLockedPlanV1>,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
pub(crate) struct WorkLockedPlanV1 {
    pub(crate) id: String,
    pub(crate) plan: Option<String>,
}

/// The efforts one entry takes as the lead, weakest first.
#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
pub(crate) struct WorkModelEffortsV1 {
    pub(crate) id: String,
    pub(crate) levels: Vec<WorkModelReasoning>,
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
pub(crate) struct WorkModelsV1 {
    pub(crate) version: u32,
    pub(crate) profile: String,
    pub(crate) entries: Vec<WorkModelEntry>,
    /// What the person chose per role.
    pub(crate) chosen: WorkModelRolesV1,
    /// What each role runs with now; null when no provider is usable.
    pub(crate) effective: WorkModelRolesV1,
    pub(crate) providers: Vec<WorkProviderStatusV1>,
    pub(crate) cloud: WorkCloudStatusV1,
    pub(crate) fault: Option<WorkModelsFaultV1>,
    /// Entries that take an effort; the rest take none.
    pub(crate) efforts: Vec<WorkModelEffortsV1>,
    /// The effort the lead runs at now; null when its model takes none.
    pub(crate) effort: Option<WorkModelReasoning>,
}

impl WorkModelsV1 {
    fn failed(profile: String, fault: WorkModelsFaultV1) -> Self {
        Self {
            version: 1,
            profile,
            entries: Vec::new(),
            chosen: WorkModelRolesV1::default(),
            effective: WorkModelRolesV1::default(),
            providers: Vec::new(),
            cloud: WorkCloudStatusV1::default(),
            fault: Some(fault),
            efforts: Vec::new(),
            effort: None,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
pub(crate) struct WorkMoreModelsV1 {
    pub(crate) provider: WorkModelProvider,
    pub(crate) entries: Vec<WorkModelEntry>,
    pub(crate) fault: Option<WorkModelsFaultV1>,
}

/// Something in the picker or Settings → AI changed; read it again.
#[derive(Clone, Debug, Serialize, Deserialize, specta::Type, tauri_specta::Event)]
#[tauri_specta(event_name = "phoinix:work-models-changed")]
pub(crate) struct WorkModelsChanged {
    pub(crate) version: u32,
}

#[cfg(feature = "work-product")]
mod product {
    use super::*;
    use zephium_app::work_models as models;
    use zephium_core::work::model::WorkModelError;

    struct AppSettings;

    impl models::WorkModelSettings for AppSettings {
        fn get(&self, key: &str) -> Option<String> {
            use zephium_core::ports::store::Store;
            APP_STORE.get().and_then(|store| store.app_setting(key))
        }
        fn set(&self, key: String, value: String) -> bool {
            use zephium_core::ports::store::Store;
            APP_STORE
                .get()
                .is_some_and(|store| store.set_app_setting(key, value))
        }
    }

    pub(super) fn install(app: &tauri::AppHandle) {
        models::install_settings(std::sync::Arc::new(AppSettings));
        let app = app.clone();
        models::set_observer(Box::new(move || {
            emit_to_privileged(
                &app,
                MAIN_LABEL,
                "phoinix:work-models-changed",
                &WorkModelsChanged { version: 1 },
            );
        }));
    }

    fn key(status: models::WorkKeyStatus) -> WorkKeyStateV1 {
        match status {
            models::WorkKeyStatus::Missing => WorkKeyStateV1::Missing,
            models::WorkKeyStatus::Set => WorkKeyStateV1::Set,
            models::WorkKeyStatus::Valid => WorkKeyStateV1::Valid,
            models::WorkKeyStatus::Invalid => WorkKeyStateV1::Invalid,
        }
    }

    fn provider_fault(fault: models::WorkKeyFault) -> WorkModelsFaultV1 {
        match fault {
            models::WorkKeyFault::WrongKey => WorkModelsFaultV1::KeyRefused,
            models::WorkKeyFault::Billing => WorkModelsFaultV1::Billing,
            models::WorkKeyFault::RateLimited => WorkModelsFaultV1::RateLimited,
            models::WorkKeyFault::ProviderDown => WorkModelsFaultV1::ProviderDown,
            models::WorkKeyFault::Offline => WorkModelsFaultV1::Unreachable,
            models::WorkKeyFault::Keychain => WorkModelsFaultV1::Keychain,
            models::WorkKeyFault::KeychainWaiting => WorkModelsFaultV1::KeychainWaiting,
            models::WorkKeyFault::Request => WorkModelsFaultV1::Request,
        }
    }

    fn checked(
        profile: ProfileId,
        provider: WorkModelProvider,
        status: models::WorkKeyStatus,
    ) -> Option<WorkModelsFaultV1> {
        models::fill_defaults(profile, provider);
        if status == models::WorkKeyStatus::Invalid {
            return Some(WorkModelsFaultV1::KeyRefused);
        }
        models::provider_failure(provider).map(provider_fault)
    }

    pub(super) fn fault(error: WorkModelError) -> WorkModelsFaultV1 {
        match error {
            WorkModelError::Network => WorkModelsFaultV1::Unreachable,
            WorkModelError::Overloaded => WorkModelsFaultV1::ProviderDown,
            WorkModelError::RateLimited { .. } => WorkModelsFaultV1::RateLimited,
            WorkModelError::OverBudget => WorkModelsFaultV1::Billing,
            WorkModelError::Protocol => WorkModelsFaultV1::Request,
            WorkModelError::Unauthorized => WorkModelsFaultV1::Keychain,
            WorkModelError::MissingKey => WorkModelsFaultV1::KeyRefused,
            _ => WorkModelsFaultV1::Invalid,
        }
    }

    /// Whether the configured base is a preset that normally expects a
    /// key (9Router), as opposed to a keyless local server.
    fn needs_key_for_base(base: &str) -> bool {
        let base = base.trim().trim_end_matches('/');
        zephium_agentic::lead::COMPATIBLE_PRESETS
            .iter()
            .any(|preset| preset.needs_key && preset.base.trim_end_matches('/') == base)
    }

    pub(super) async fn view(profile: ProfileId, fault: Option<WorkModelsFaultV1>) -> WorkModelsV1 {
        let view = models::view(profile).await;
        // Phoinix Ask AI runs on the person's own provider key (including a
        // custom OpenAI-compatible base URL). Zephium Cloud / hosted catalog
        // entries, providers and plan state are never exposed.
        // Custom-only: the native fallback never offers another provider's
        // catalog, key or plan. Only the person's own compatible endpoint
        // is listed, chosen or effective here.
        let mut entries: Vec<WorkModelEntry> = view
            .entries
            .into_iter()
            .filter(|entry| entry.model.provider == WorkModelProvider::Compatible)
            .collect();
        // A manually named compatible model may not be in the endpoint's
        // /models list; its stored choice still has to be viewable and
        // effective, so synthesize its entry exactly as the listing does.
        for id in view.chosen.iter().chain(view.effective.iter()).flatten() {
            if !entries.iter().any(|entry| &entry.id == id) {
                if let Some(entry) = id
                    .strip_prefix("compatible/")
                    .and_then(zephium_agentic::lead::manual_compatible_entry)
                {
                    entries.push(entry);
                }
            }
        }
        let known = |id: &str| entries.iter().any(|entry| entry.id == id);
        let [lead, page, light] = view.chosen;
        let chosen = WorkModelRolesV1 {
            lead: lead.filter(|id| known(id)),
            page: page.filter(|id| known(id)),
            light: light.filter(|id| known(id)),
        };
        let [lead, page, light] = view.effective;
        let effective = WorkModelRolesV1 {
            lead: lead.filter(|id| known(id)),
            page: page.filter(|id| known(id)),
            light: light.filter(|id| known(id)),
        };
        let efforts: Vec<WorkModelEffortsV1> = view
            .efforts
            .into_iter()
            .filter(|effort| entries.iter().any(|entry| entry.id == effort.id))
            .map(|(id, levels)| WorkModelEffortsV1 { id, levels })
            .collect();
        WorkModelsV1 {
            version: 1,
            profile: profile.to_string(),
            entries,
            chosen,
            effective,
            providers: view
                .providers
                .into_iter()
                .filter(|provider| provider.provider == WorkModelProvider::Compatible)
                .map(|provider| WorkProviderStatusV1 {
                    provider: provider.provider,
                    key: key(provider.key),
                    fault: provider.fault.map(provider_fault),
                    needs_key: provider.base.as_deref().is_some_and(needs_key_for_base),
                    base: provider.base,
                })
                .collect(),
            cloud: WorkCloudStatusV1::default(),
            fault,
            efforts,
            effort: view.effort,
        }
    }

    pub(super) async fn act(profile: ProfileId, action: Action) -> Option<WorkModelsFaultV1> {
        let result = match action {
            // No hosted catalog refresh: Phoinix has no Zephium Cloud.
            Action::Read => Ok(()),
            Action::Choose(role, id) => {
                if let Some(id) = &id {
                    // Custom-only, including a manually named compatible
                    // model (`compatible/<model>`) the endpoint did not
                    // list. Persisting that choice is the model store's
                    // job; if it refuses an unlisted id, say so instead
                    // of pretending the choice took.
                    if !id.starts_with("compatible/") {
                        return Some(WorkModelsFaultV1::Invalid);
                    }
                }
                models::choose(profile, role, id.as_deref())
            }
            Action::Effort(effort) => models::set_effort(profile, effort),
            Action::SetKey(provider, _) if provider != WorkModelProvider::Compatible => {
                return Some(WorkModelsFaultV1::Invalid)
            }
            Action::SetKey(provider, secret) => match models::set_key(provider, secret).await {
                Ok(status) => return checked(profile, provider, status),
                Err(WorkModelError::BadRequest) => return Some(WorkModelsFaultV1::Invalid),
                Err(error) => Err(error),
            },
            Action::TestKey(provider) if provider != WorkModelProvider::Compatible => {
                return Some(WorkModelsFaultV1::Invalid)
            }
            Action::TestKey(provider) => match models::test_key(provider).await {
                Ok(status) => return checked(profile, provider, status),
                Err(error) => Err(error),
            },
            Action::ClearKey(provider) if provider != WorkModelProvider::Compatible => {
                return Some(WorkModelsFaultV1::Invalid)
            }
            Action::ClearKey(provider) => models::clear_key(provider).await,
            Action::Endpoint(base) => {
                // A choice names a model on the old endpoint; it means
                // nothing on a new one. Capture this profile's compatible
                // choices first, then clear them once the base actually
                // changes. (Other profiles' choices are the model
                // store's to invalidate with the base itself.)
                let before = models::view(profile).await;
                let old_base = before
                    .providers
                    .iter()
                    .find(|row| row.provider == WorkModelProvider::Compatible)
                    .and_then(|row| row.base.clone());
                let normalize = |base: &Option<String>| {
                    base.as_deref()
                        .map(str::trim)
                        .filter(|base| !base.is_empty())
                        .map(|base| base.trim_end_matches('/').to_owned())
                };
                let changed = normalize(&old_base) != normalize(&base);
                let result = models::set_compatible_base(base.as_deref()).await;
                if result.is_ok() && changed {
                    for (role, chosen) in [
                        WorkModelRole::Lead,
                        WorkModelRole::Page,
                        WorkModelRole::Light,
                    ]
                    .into_iter()
                    .zip(before.chosen.iter())
                    {
                        if chosen
                            .as_deref()
                            .is_some_and(|id| id.starts_with("compatible/"))
                        {
                            let _ = models::choose(profile, role, None);
                        }
                    }
                }
                result
            }
        };
        result.err().map(fault)
    }

    pub(super) async fn more(
        provider: WorkModelProvider,
    ) -> Result<Vec<WorkModelEntry>, WorkModelsFaultV1> {
        if provider != WorkModelProvider::Compatible {
            return Err(WorkModelsFaultV1::Invalid);
        }
        models::more_models(provider)
            .await
            .map_err(|error| match error {
                WorkModelError::Unauthorized => WorkModelsFaultV1::KeyRefused,
                WorkModelError::MissingKey => WorkModelsFaultV1::KeyRefused,
                error => fault(error),
            })
    }
}

pub(crate) enum Action {
    Read,
    Choose(WorkModelRole, Option<String>),
    Effort(Option<WorkModelReasoning>),
    SetKey(WorkModelProvider, String),
    TestKey(WorkModelProvider),
    ClearKey(WorkModelProvider),
    Endpoint(Option<String>),
}

pub(crate) fn install(app: &tauri::AppHandle) {
    #[cfg(feature = "work-product")]
    product::install(app);
    #[cfg(not(feature = "work-product"))]
    let _ = app;
}

fn action_name(action: &Action) -> &'static str {
    match action {
        Action::Read => "read",
        Action::Choose(..) => "choose",
        Action::Effort(..) => "effort",
        Action::SetKey(..) => "set_key",
        Action::TestKey(..) => "test_key",
        Action::ClearKey(..) => "clear_key",
        Action::Endpoint(..) => "endpoint",
    }
}

fn log(arguments: std::fmt::Arguments<'_>) {
    #[cfg(feature = "work-product")]
    super::work_provider::record_diagnostic(arguments);
    #[cfg(not(feature = "work-product"))]
    super::write_diagnostic(arguments);
}

/// Models are app-wide except choices, which belong to the Work profile the
/// caller names; the id must parse exactly.
fn profile_of(caller: &WebviewWindow, expected: &str, label: &str) -> Option<ProfileId> {
    if !authorize(caller, CallerPolicy::Main, label) {
        return None;
    }
    ProfileId::parse(expected).filter(|id| id.to_string() == expected)
}

async fn respond(
    caller: WebviewWindow,
    expected_profile: String,
    action: Action,
    label: &'static str,
) -> WorkModelsV1 {
    let Some(profile) = profile_of(&caller, &expected_profile, label) else {
        return WorkModelsV1::failed(expected_profile, WorkModelsFaultV1::Unavailable);
    };
    let name = action_name(&action);
    #[cfg(feature = "work-product")]
    {
        let fault = product::act(profile, action).await;
        log(format_args!(
            "work: phase=models action={name} fault={fault:?}"
        ));
        product::view(profile, fault).await
    }
    #[cfg(not(feature = "work-product"))]
    {
        let _ = (profile, action);
        log(format_args!(
            "work: phase=models action={name} fault=unavailable"
        ));
        WorkModelsV1::failed(expected_profile, WorkModelsFaultV1::Unavailable)
    }
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn work_models(caller: WebviewWindow, expected_profile: String) -> WorkModelsV1 {
    respond(caller, expected_profile, Action::Read, "work_models").await
}

/// How a run would search the web with the models chosen now.
#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, specta::Type, Eq, PartialEq)]
#[serde(rename_all = "snake_case")]
pub(crate) enum WorkSearchReadyV1 {
    /// The person's search engine's results page, read in the agent browser
    /// with no model; a model's search answers only when the page cannot be used.
    Browser,
    /// A chosen model's own provider search.
    Native,
    /// The fixed public search with the person's OpenAI key.
    OpenAi,
    #[default]
    Unavailable,
}

/// A narrow readiness contract for the Work composer. Only a missing lead blocks.
#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
pub(crate) struct WorkModelsReadyV1 {
    pub(crate) version: u16,
    pub(crate) profile: String,
    pub(crate) ready: bool,
    pub(crate) missing_roles: Vec<WorkModelRole>,
    #[serde(default)]
    pub(crate) search: WorkSearchReadyV1,
    pub(crate) fault: Option<WorkModelsFaultV1>,
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn work_models_ready(
    caller: WebviewWindow,
    expected_profile: String,
) -> WorkModelsReadyV1 {
    let profile = profile_of(&caller, &expected_profile, "work_models_ready");
    #[cfg(feature = "work-product")]
    let (ready, search) = match profile {
        Some(profile) => {
            // Custom-only readiness: the effective lead must be a
            // compatible model on a configured endpoint, with a key when
            // that endpoint needs one (9Router). No other provider's
            // fallback makes Work ready here.
            let view = product::view(profile, None).await;
            let provider = view
                .providers
                .iter()
                .find(|row| row.provider == WorkModelProvider::Compatible);
            let usable = provider.is_some_and(|row| {
                row.base.is_some()
                    && row.key != WorkKeyStateV1::Invalid
                    && (!row.needs_key || row.key != WorkKeyStateV1::Missing)
            });
            let ready = usable
                && view.effective.lead.as_deref().is_some_and(|id| {
                    view.entries.iter().any(|entry| {
                        entry.id == id && entry.model.provider == WorkModelProvider::Compatible
                    })
                });
            // Runs search results pages in the agent browser wherever Work
            // runs; no provider-native or OpenAI search fallback is offered.
            let search = if cfg!(any(target_os = "macos", target_os = "windows")) {
                WorkSearchReadyV1::Browser
            } else {
                WorkSearchReadyV1::Unavailable
            };
            (ready, search)
        }
        None => (false, WorkSearchReadyV1::Unavailable),
    };
    #[cfg(not(feature = "work-product"))]
    let (ready, search) = (false, WorkSearchReadyV1::Unavailable);
    WorkModelsReadyV1 {
        version: 1,
        profile: expected_profile,
        ready,
        missing_roles: if ready {
            vec![]
        } else {
            vec![WorkModelRole::Lead]
        },
        search,
        fault: (profile.is_none() || !cfg!(feature = "work-product"))
            .then_some(WorkModelsFaultV1::Unavailable),
    }
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn work_choose_model(
    caller: WebviewWindow,
    expected_profile: String,
    role: WorkModelRole,
    id: Option<String>,
) -> WorkModelsV1 {
    respond(
        caller,
        expected_profile,
        Action::Choose(role, id),
        "work_choose_model",
    )
    .await
}

/// The lead's reasoning effort for this profile; null returns it to each model's default.
#[tauri::command]
#[specta::specta]
pub(crate) async fn work_set_model_effort(
    caller: WebviewWindow,
    expected_profile: String,
    effort: Option<WorkModelReasoning>,
) -> WorkModelsV1 {
    respond(
        caller,
        expected_profile,
        Action::Effort(effort),
        "work_set_model_effort",
    )
    .await
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn work_set_provider_key(
    caller: WebviewWindow,
    expected_profile: String,
    provider: WorkModelProvider,
    key: String,
) -> WorkModelsV1 {
    respond(
        caller,
        expected_profile,
        Action::SetKey(provider, key),
        "work_set_provider_key",
    )
    .await
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn work_test_provider_key(
    caller: WebviewWindow,
    expected_profile: String,
    provider: WorkModelProvider,
) -> WorkModelsV1 {
    respond(
        caller,
        expected_profile,
        Action::TestKey(provider),
        "work_test_provider_key",
    )
    .await
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn work_clear_provider_key(
    caller: WebviewWindow,
    expected_profile: String,
    provider: WorkModelProvider,
) -> WorkModelsV1 {
    respond(
        caller,
        expected_profile,
        Action::ClearKey(provider),
        "work_clear_provider_key",
    )
    .await
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn work_set_model_endpoint(
    caller: WebviewWindow,
    expected_profile: String,
    base: Option<String>,
) -> WorkModelsV1 {
    respond(
        caller,
        expected_profile,
        Action::Endpoint(base),
        "work_set_model_endpoint",
    )
    .await
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn work_more_models(
    caller: WebviewWindow,
    expected_profile: String,
    provider: WorkModelProvider,
) -> WorkMoreModelsV1 {
    let refused = |fault| WorkMoreModelsV1 {
        provider,
        entries: Vec::new(),
        fault: Some(fault),
    };
    if profile_of(&caller, &expected_profile, "work_more_models").is_none() {
        return refused(WorkModelsFaultV1::Unavailable);
    }
    #[cfg(feature = "work-product")]
    {
        match product::more(provider).await {
            Ok(entries) => {
                log(format_args!(
                    "work: phase=models action=more entries={}",
                    entries.len()
                ));
                WorkMoreModelsV1 {
                    provider,
                    entries,
                    fault: None,
                }
            }
            Err(fault) => {
                log(format_args!(
                    "work: phase=models action=more fault={fault:?}"
                ));
                refused(fault)
            }
        }
    }
    #[cfg(not(feature = "work-product"))]
    refused(WorkModelsFaultV1::Unavailable)
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, specta::Type, Eq, PartialEq)]
#[serde(rename_all = "snake_case")]
pub(crate) enum WorkLocalServerKindV1 {
    NineRouter,
    Ollama,
    LmStudio,
}

/// A model server found running on this Mac.
#[derive(Clone, Debug, Serialize, Deserialize, specta::Type)]
pub(crate) struct WorkLocalServerV1 {
    pub(crate) kind: WorkLocalServerKindV1,
    pub(crate) base: String,
    pub(crate) models: u32,
    /// Display name for the detected server, such as `9Router`, so the
    /// frame never has to map kinds to names itself.
    #[serde(default)]
    pub(crate) label: String,
    /// Whether this server normally expects the person's own API key.
    /// 9Router does, so detecting it is not by itself a ready setup.
    #[serde(default)]
    pub(crate) needs_key: bool,
}

/// The display name and key expectation of a detected local server.
fn local_server_label(kind: WorkLocalServerKindV1) -> (&'static str, bool) {
    match kind {
        WorkLocalServerKindV1::NineRouter => ("9Router", true),
        WorkLocalServerKindV1::Ollama => ("Ollama", false),
        WorkLocalServerKindV1::LmStudio => ("LM Studio", false),
    }
}

/// 9Router, Ollama and LM Studio on their default ports, for one-click setup.
#[tauri::command]
#[specta::specta]
pub(crate) async fn work_local_servers(caller: WebviewWindow) -> Vec<WorkLocalServerV1> {
    if !authorize(&caller, CallerPolicy::Main, "work_local_servers") {
        return Vec::new();
    }
    #[cfg(feature = "work-product")]
    {
        use zephium_agentic::lead::{detect_local_servers, LocalServerKind};
        detect_local_servers()
            .await
            .into_iter()
            .map(|server| {
                let kind = match server.kind {
                    LocalServerKind::NineRouter => WorkLocalServerKindV1::NineRouter,
                    LocalServerKind::Ollama => WorkLocalServerKindV1::Ollama,
                    LocalServerKind::LmStudio => WorkLocalServerKindV1::LmStudio,
                };
                let (label, needs_key) = local_server_label(kind);
                WorkLocalServerV1 {
                    kind,
                    base: server.base.to_owned(),
                    models: u32::try_from(server.models).unwrap_or(u32::MAX),
                    label: label.to_owned(),
                    needs_key,
                }
            })
            .collect()
    }
    #[cfg(not(feature = "work-product"))]
    Vec::new()
}

#[cfg(test)]
mod release_tests {
    use super::*;

    #[test]
    fn readiness_and_provider_faults_have_stable_wire_shapes() {
        let ready = WorkModelsReadyV1 {
            version: 1,
            profile: "profile".into(),
            ready: false,
            missing_roles: vec![WorkModelRole::Lead],
            search: WorkSearchReadyV1::Unavailable,
            fault: None,
        };
        assert_eq!(
            serde_json::to_value(ready).unwrap(),
            serde_json::json!({
                "version": 1, "profile": "profile", "ready": false,
                "missing_roles": ["lead"], "search": "unavailable", "fault": null
            })
        );
        let mut provider = WorkProviderStatusV1 {
            provider: WorkModelProvider::Compatible,
            key: WorkKeyStateV1::Valid,
            fault: None,
            base: Some("http://127.0.0.1:20128/v1".into()),
            needs_key: true,
        };
        assert!(serde_json::to_value(&provider)
            .unwrap()
            .get("fault")
            .is_none());
        provider.fault = Some(WorkModelsFaultV1::Billing);
        let value = serde_json::to_value(provider).unwrap();
        assert_eq!(value["key"], "valid");
        assert_eq!(value["fault"], "billing");
        assert_eq!(value["needs_key"], true);
    }

    #[test]
    fn local_servers_carry_their_name_and_key_expectation() {
        assert_eq!(
            local_server_label(WorkLocalServerKindV1::NineRouter),
            ("9Router", true)
        );
        assert_eq!(
            local_server_label(WorkLocalServerKindV1::Ollama),
            ("Ollama", false)
        );
        assert_eq!(
            local_server_label(WorkLocalServerKindV1::LmStudio),
            ("LM Studio", false)
        );
        let server = WorkLocalServerV1 {
            kind: WorkLocalServerKindV1::NineRouter,
            base: "http://127.0.0.1:20128/v1".into(),
            models: 2,
            label: "9Router".into(),
            needs_key: true,
        };
        let value = serde_json::to_value(server).unwrap();
        assert_eq!(value["kind"], "nine_router");
        assert_eq!(value["label"], "9Router");
        assert_eq!(value["needs_key"], true);
    }
}
