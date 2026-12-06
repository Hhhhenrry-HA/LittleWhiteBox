import { withExtensionJsApiManifest } from '../../variables/state3/skill/public-api';
import { withIframeRendererJsApiManifest } from '../../iframe-renderer/assistant-api';
import { withPreviewManifest } from '../../live-page-inspection/preview-api.js';

// Host execution and the assistant's approval analysis use the same extensions.
export function withAssistantJsApiManifest(manifest = {}) {
    return withPreviewManifest(withIframeRendererJsApiManifest(withExtensionJsApiManifest(manifest)));
}
