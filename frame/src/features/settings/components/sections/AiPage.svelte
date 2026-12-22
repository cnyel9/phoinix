<script lang="ts">
  import * as m from "$shared/i18n/messages";
  import type { WorkModelEntry, WorkModelRole } from "$shared/ipc/bindings";
  import { tabs } from "$domain/tabs";
  import {
    ModelsSession,
    compatibleBase,
    compatibleNeedsKey,
    entryOf,
    pickerGroups,
    providerName,
    usable,
  } from "$domain/ai";
  import Button from "$shared/ui/Button";
  import Select from "$shared/ui/Select";
  import SettingsGroup from "$shared/ui/SettingsGroup";
  import SettingsRow from "$shared/ui/SettingsRow";
  import AiProviderRow from "../AiProviderRow.svelte";
  import AiVoiceRow from "../AiVoiceRow.svelte";
  import WorkDecisions from "../WorkDecisions.svelte";
  import Field from "$shared/ui/Field";

  let profile = $derived(tabs.profile());
  let session = $state.raw<ModelsSession | null>(null);
  $effect(() => {
    const id = profile && profile.kind !== "incognito" ? profile.id : null;
    if (!id) return;
    const owner = new ModelsSession(id);
    session = owner;
    void owner.start();
    return () => {
      owner.dispose();
      if (session === owner) session = null;
    };
  });

  const models = $derived(session?.models ?? null);
  // The person's own server says which models it serves.
  $effect(() => {
    if (usable(models, "compatible")) void session?.listEndpoint();
  });
  const AUTO = "auto";
  let expanded = $state(false);
  const roles: {
    role: Exclude<WorkModelRole, "decision">;
    title: () => string;
    description: () => string;
  }[] = [
    { role: "lead", title: m.ai_role_lead, description: m.ai_role_lead_desc },
    { role: "page", title: m.ai_role_page, description: m.ai_role_page_byok_desc },
    { role: "light", title: m.ai_role_light, description: m.ai_role_light_desc },
  ];
  // Phoinix AI is the person's own OpenAI-compatible server only: no hosted
  // catalog, no account, no other provider rows.
  const anyUsable = $derived(!!models && usable(models, "compatible"));
  const base = $derived(compatibleBase(models));
  const needsKey = $derived(compatibleNeedsKey(models));
  // A new base address invalidates the expanded Compatible listing too.
  let expandedFor = $state<string | null>(null);
  $effect(() => {
    if (expandedFor !== null && expandedFor !== base) {
      expanded = false;
      expandedFor = null;
    }
  });
  let manualModel = $state("");
  async function applyManualModel() {
    const id = manualModel.trim();
    if (!id || !session) return;
    // The endpoint's own /models list is preferred; this is the fallback for
    // a server that does not list, or a model it does not name.
    const entry = id.startsWith("compatible/") ? id : `compatible/${id}`;
    for (const role of ["page", "lead", "light"] as const) {
      if (!(await session.choose(role, entry))) return;
    }
    manualModel = "";
  }

  function label(entry: WorkModelEntry) {
    const provider = entry.model.provider;
    const note = [
      entry.supports.vision ? m.ai_capability_vision() : null,
      entry.supports.native_search ? m.ai_capability_search() : null,
      entry.recommended && entry.roles.includes("light") ? m.ai_capability_fast() : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const name =
      provider === "compatible"
        ? entry.display_name
        : `${entry.display_name} · ${providerName(provider)}`;
    return note ? `${name} · ${note}` : name;
  }

  function options(role: Exclude<WorkModelRole, "decision">) {
    const effective = entryOf(models, models?.effective[role]);
    const automatic = {
      value: AUTO,
      label: effective ? m.ai_role_auto({ model: effective.display_name }) : m.ai_role_auto_none(),
    };
    const offered = pickerGroups(models, role, [
      ...(session?.endpoint ?? []),
      ...(expanded ? (session?.more ?? []) : []),
    ]).ready.flatMap((group) => group.entries);
    return [
      automatic,
      ...offered.map((entry) => ({ value: entry.id, label: label(entry) })),
    ];
  }
</script>

{#if !profile || profile.kind === "incognito"}<p class="ai-note">{m.work_regular_profile()}</p>
{:else if session?.unavailable && !models}<p class="ai-note" role="alert">{m.ai_unavailable()}</p>
{:else}
  {#if !anyUsable}<p class="ai-note">{m.ai_byok_start()}</p>{/if}

  <SettingsGroup title={m.ai_keys_group()} description={m.ai_keys_note()}>
    {#if session}<AiProviderRow {session} provider="compatible" />{/if}
  </SettingsGroup>

  <SettingsGroup
    title={m.ai_roles_group()}
    description={anyUsable ? m.ai_roles_note() : m.ai_roles_none()}
  >
    {#each roles as row (row.role)}
      <SettingsRow title={row.title()} description={row.description()}
        >{#key session?.fault?.action === `choose:${row.role}` ? session.fault : null}<Select
            label={row.title()}
            labelHidden
            options={options(row.role)}
            value={models?.chosen[row.role] ?? AUTO}
            disabled={!anyUsable || !!session?.busy}
            onchange={(value) => void session?.choose(row.role, value === AUTO ? null : value)}
          />{/key}</SettingsRow
      >
      {#if session?.fault?.action === `choose:${row.role}`}<p class="ai-note" role="alert">
          {m.work_model_failed()}
        </p>{/if}
    {/each}
    <div class="more">
      <Button
        size="compact"
        pending={session?.listingMore}
        onclick={() => {
          expanded = true;
          expandedFor = base;
          void session?.listMore(["compatible"]);
        }}>{m.ai_more_models()}</Button
      >
    </div>
    {#if session?.fault?.action === "more"}<p class="ai-note" role="alert">
        {m.ai_more_failed()}
      </p>{/if}
  </SettingsGroup>
  <AiVoiceRow />
  <WorkDecisions profile={profile.id} />
  {#if base}<SettingsGroup
      title={m.ai_manual_model()}
      description={m.ai_manual_model_help()}
    >
      <div class="manual">
        <Field
          label={m.ai_manual_model()}
          labelHidden
          placeholder="model-id"
          autocomplete="off"
          spellcheck="false"
          bind:value={manualModel}
        />
        <Button
          size="compact"
          pending={!!session?.busy}
          disabled={!anyUsable || !manualModel.trim() || !!session?.busy}
          onclick={() => void applyManualModel()}>{m.ai_manual_model_apply()}</Button
        >
      </div>
      {#if needsKey}<p class="ai-note" role="status">{m.ai_nine_router_needs_key()}</p>{/if}
      {#if session?.fault?.action.startsWith("choose:")}<p class="ai-note" role="alert">
          {m.work_model_failed()}
        </p>{/if}
    </SettingsGroup>{/if}
{/if}

<style>
  .ai-note {
    margin: 0 16px;
    font-size: var(--text-label);
    line-height: 1.5;
    color: var(--color-muted);
  }

  .more {
    padding: 12px 14px;
  }

  .manual {
    display: flex;
    align-items: start;
    gap: 8px;
    padding: 12px 14px;
  }

  .manual :global(.ui-field) {
    flex: 1;
  }
</style>
