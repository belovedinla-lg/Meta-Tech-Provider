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
     * Send an interactive button message (up to 3 reply buttons).
     * @param buttonTitles button labels in order (max 3, blanks skipped).
     */
    MessageResponse sendButtonMessage(String phoneNumberId, String to, String text,
                                      java.util.List<String> buttonTitles, String accessToken);

    /**
     * Send a media message (image, video, audio, document) via a public URL.
     * @param mediaType one of "image", "video", "audio", "document".
     * @param caption optional; null/blank = no caption (audio ignores caption).
     */
    MessageResponse sendMediaMessage(String phoneNumberId, String to, String mediaType,
                                     String mediaUrl, String caption, String accessToken);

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
}
