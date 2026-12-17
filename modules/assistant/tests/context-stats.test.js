import test from 'node:test';
import assert from 'node:assert/strict';
import { createContextStatsController, recordMainUsage, reportedContextTokens } from '../app-src/runtime/context-stats.js';
import { recordModelUsage } from '../../agent-core/runtime/prompt-cache-usage.js';

// Wrong usage: only the matching main model measures the window; all reported requests count towards the session.
test('the main input survives auxiliary requests and reload, but not an unmetered main response', () => {
    const state = {};
    const providerConfig = { provider: 'anthropic', model: 'fixture' };
    const run = { providerConfig };
    recordMainUsage(state, run, { input_tokens: 1225, cache_read_input_tokens: 106937, output_tokens: 508 });
    recordModelUsage(state, run, { prompt_tokens: 500, prompt_cache_hit_tokens: 400 }, { auxiliary: true });
    const restored = structuredClone(state);
    assert.equal(reportedContextTokens(restored, providerConfig), 108162);
    assert.equal(reportedContextTokens(restored, { ...providerConfig, model: 'other' }), undefined);
    assert.equal(reportedContextTokens(restored, { ...providerConfig, provider: 'other' }), undefined);
    recordMainUsage(restored, run, undefined);
    assert.equal(reportedContextTokens(restored, providerConfig), undefined);
    assert.equal(restored.modelUsage.total.inputTokens, 108662);
    assert.equal(restored.modelUsage.total.cachedInputTokens, 107337);
});

test('input budget reserves configured output without a provider-wide discount', () => {
    let config = { maxTokens: 64000 };
    const state = {};
    const controller = createContextStatsController({
        state,
        getActiveProviderConfig: () => config,
        TOOL_DEFINITIONS: [],
        MAX_CONTEXT_TOKENS: 256000,
        SUMMARY_TRIGGER_TOKENS: 228000,
    });
    assert.equal(controller.requestInputLimit(), 192000);
    assert.equal(controller.compactionThreshold(), 192000);
    controller.updateContextStats([]);
    assert.equal(state.contextStats.budgetTokens, 256000);

    // Switching the active provider's output allowance updates both budgets.
    config = { maxTokens: 32000 };
    assert.equal(controller.requestInputLimit(), 224000);
    assert.equal(controller.compactionThreshold(), 224000);

    config = { maxTokens: 16000 };
    assert.equal(controller.requestInputLimit(), 240000);
    assert.equal(controller.compactionThreshold(), 228000);
});
