package com.smartx.metaprovider.meta;

import com.smartx.metaprovider.meta.dto.BusinessTokenDto;
import com.smartx.metaprovider.meta.dto.MessageResponse;
import com.smartx.metaprovider.meta.dto.TemplateConfig;

public interface MetaApiClient {

    /**
     * Exchange a short-lived token code for a long-lived business access token.
     * Must complete within 30 seconds of token code issuance.
     */
    BusinessTokenDto exchangeToken(String code, String wabaId);

    /**
     * Register a phone number with the WhatsApp Cloud API.
     * Throws DuplicateRegistrationException if already registered.
     */
    void registerPhoneNumber(String phoneNumberId, String accessToken);

    /**
     * Subscribe the application to webhook events for the given WABA.
     */
    void subscribeWebhook(String wabaId, String accessToken, String webhookUrl, String verifyToken);

    /**
     * Send a plain text message via WhatsApp Cloud API.
     */
    MessageResponse sendTextMessage(String phoneNumberId, String to, String text, String accessToken);

    /**
     * Send an approved template message via WhatsApp Cloud API.
     */
    MessageResponse sendTemplateMessage(String phoneNumberId, String to, TemplateConfig template, String accessToken);

    /**
     * Best-effort fetch of the email of the user whose token this is. Returns null
     * if the token doesn't have email scope or the call fails — never throws.
     */
    String fetchUserEmail(String accessToken);

    /**
     * Best-effort fetch of the business display name for a WABA. Returns null
     * if the call fails or the field isn't present — never throws. Used to
     * backfill Customer.business_name during onboarding.
     */
    String fetchBusinessName(String wabaId, String accessToken);

    /**
     * Send an interactive button message (up to 3 reply buttons).
     * @param buttonTitles button labels in order (max 3, blanks skipped).
     */
    MessageResponse sendButtonMessage(String phoneNumberId, String to, String text,
                                      java.util.List<String> buttonTitles, String accessToken);

    /**
     * Send a media message (image, video, audio, document) via a public URL.
     * Slow path: Meta has to fetch the URL before delivering, which causes
     * out-of-order arrival when followed by lighter messages. Prefer the
     * upload + send-by-id pair below for production flows.
     * @param mediaType one of "image", "video", "audio", "document".
     * @param caption optional; null/blank = no caption (audio ignores caption).
     */
    MessageResponse sendMediaMessage(String phoneNumberId, String to, String mediaType,
                                     String mediaUrl, String caption, String accessToken);

    /**
     * Download mediaUrl and upload its bytes to Meta's /media endpoint, returning
     * a media id. Subsequent sends by id are ~10x faster than by link and arrive
     * in the order they were sent. Cached per (phoneNumberId, url) for the
     * lifetime of the JVM.
     */
    String uploadMediaFromUrl(String phoneNumberId, String mediaUrl, String accessToken);

    /**
     * Upload raw bytes (e.g. from an agent file picker) to Meta's /media endpoint.
     * Same purpose as uploadMediaFromUrl but skips the URL fetch.
     */
    String uploadMediaBytes(String phoneNumberId, byte[] bytes, String mimeType,
                            String filename, String accessToken);

    /**
     * Send a media message using a previously uploaded media id (from
     * uploadMediaFromUrl). Avoids Meta's URL-fetch latency.
     */
    MessageResponse sendMediaMessageById(String phoneNumberId, String to, String mediaType,
                                         String mediaId, String caption, String accessToken);

    /**
     * Send an interactive list message. v1 puts every row in a single section.
     * Meta caps the trigger label at 20 chars and total rows at 10.
     */
    MessageResponse sendListMessage(String phoneNumberId, String to, String body,
                                    String buttonLabel, java.util.List<String> rowTitles,
                                    String accessToken);

    /**
     * Send a "share your location" interactive prompt. The user's reply arrives as
     * a webhook with messages[0].location.{latitude,longitude,name?,address?}.
     */
    MessageResponse sendLocationRequest(String phoneNumberId, String to, String prompt, String accessToken);

    // ── Templates ───────────────────────────────────────────────────────────────

    /** Result of a template create call: Meta's id + initial status (usually PENDING). */
    record TemplateCreateResult(String id, String status) {}

    /**
     * Full template definition we ship to Meta. Only body+name+category+language are
     * required; the rest are optional. variableExamples align with {{1}}, {{2}}…
     * Buttons items are: {"type":"QUICK_REPLY","text":...} or
     * {"type":"URL","text":...,"url":...} (the URL may contain a single {{1}} variable
     * — Meta requires an example for it, set in `urlExample`).
     */
    record CreateTemplatePayload(
            String name, String category, String language,
            String bodyText, java.util.List<String> variableExamples,
            String headerFormat,   // null/TEXT/IMAGE/VIDEO/DOCUMENT
            String headerText,     // only when headerFormat == TEXT
            String headerHandle,   // only when headerFormat is media — from uploadResumableHandle
            String footerText,
            java.util.List<java.util.Map<String, Object>> buttons,
            String urlButtonExample,
            /**
             * Carousel cards. When non-null/empty, the template body is still BODY,
             * but the single header/footer/main-buttons are ignored — each card has
             * its own header (image), body, and one URL button.
             * Card shape: {headerHandle, bodyText, buttonText, buttonUrl}
             */
            java.util.List<java.util.Map<String, Object>> cards,
            // Authentication-only fields
            Boolean addSecurityRecommendation,
            Integer codeExpirationMinutes,
            String otpButtonText
    ) {}

    /** Submit a new template to Meta for approval. */
    TemplateCreateResult createTemplate(String wabaId, CreateTemplatePayload payload, String accessToken);

    /**
     * Resumable upload to /<APP_ID>/uploads → returns the `h` handle Meta wants in
     * a media-header template's example block. Different endpoint family from
     * /<phone>/media: this one is app-scoped and only used at template-creation
     * time. Step 1 opens a session, step 2 streams bytes.
     */
    String uploadResumableHandle(byte[] bytes, String mimeType, String accessToken);

    /** Delete by name (drops every language variant). */
    void deleteTemplate(String wabaId, String name, String accessToken);

    /** Bytes + mime type fetched from a Meta media id (for inbound media or re-display). */
    record MediaDownload(byte[] bytes, String mimeType) {}

    /**
     * Download media bytes by id. Two-step under the hood: GET /{id} → returns a
     * signed CDN URL + mime; GET that URL with the bearer token → returns bytes.
     * Throws if Meta says the media is gone (links expire ~30 days after upload).
     */
    MediaDownload downloadMedia(String mediaId, String accessToken);

    /** Each entry has the latest status straight from Meta. */
    record TemplateInfo(String id, String name, String language, String category, String status, String reason) {}

    /** Fetch all templates for a WABA, used by the refresh-from-Meta button. */
    java.util.List<TemplateInfo> listTemplates(String wabaId, String accessToken);
}
