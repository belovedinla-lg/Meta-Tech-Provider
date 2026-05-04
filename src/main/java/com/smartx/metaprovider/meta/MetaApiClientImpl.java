package com.smartx.metaprovider.meta;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.config.AppProperties;
import com.smartx.metaprovider.meta.dto.BusinessTokenDto;
import com.smartx.metaprovider.meta.dto.MessageResponse;
import com.smartx.metaprovider.meta.dto.TemplateConfig;
import com.smartx.metaprovider.meta.exception.DuplicateRegistrationException;
import com.smartx.metaprovider.meta.exception.MetaApiException;
import com.smartx.metaprovider.meta.exception.TokenExpiredException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Component
public class MetaApiClientImpl implements MetaApiClient {

    private static final int MAX_RETRIES = 3;
    private static final long[] BACKOFF_MS = {1000L, 2000L, 4000L};

    private final RestTemplate restTemplate;
    private final AppProperties appProperties;
    private final ObjectMapper objectMapper;
    // Cache uploaded media ids per (phoneNumberId, url). Meta media ids live ~30 days;
    // a process restart will harmlessly re-upload. Persist to DB later if needed.
    private final java.util.concurrent.ConcurrentMap<String, String> mediaIdCache = new java.util.concurrent.ConcurrentHashMap<>();

    public MetaApiClientImpl(AppProperties appProperties) {
        this.appProperties = appProperties;
        this.restTemplate = new RestTemplate();
        this.objectMapper = new ObjectMapper();
    }

    private String graphUrl(String path) {
        return "https://graph.facebook.com/" + appProperties.getMeta().getGraphApiVersion() + path;
    }

    @Override
    public BusinessTokenDto exchangeToken(String code, String wabaId) {
        String url = graphUrl("/oauth/access_token");
        Map<String, String> body = Map.of(
                "client_id", appProperties.getMeta().getAppId(),
                "client_secret", appProperties.getMeta().getAppSecret(),
                "code", code
        );
        return executeWithRetry("exchangeToken", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(body, null), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            if (node.has("error")) {
                String errorCode = node.path("error").path("code").asText();
                if ("100".equals(errorCode) || errorCode.contains("expired")) {
                    throw new TokenExpiredException("Token code has expired");
                }
                throw new MetaApiException("Token exchange failed: " + node.path("error").path("message").asText(), response.getStatusCode().value());
            }
            BusinessTokenDto dto = new BusinessTokenDto();
            dto.setAccessToken(node.path("access_token").asText());
            dto.setTokenType(node.path("token_type").asText("Bearer"));
            return dto;
        }, false);
    }

    @Override
    public void registerPhoneNumber(String phoneNumberId, String accessToken) {
        String url = graphUrl("/" + phoneNumberId + "/register");
        Map<String, Object> body = Map.of(
                "messaging_product", "whatsapp",
                "pin", appProperties.getMeta().getDefaultPhonePin()
        );
        executeWithRetry("registerPhoneNumber", () -> {
            try {
                restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            } catch (HttpClientErrorException e) {
                String responseBody = e.getResponseBodyAsString();
                if (responseBody.contains("already_registered") || responseBody.contains("Duplicate")) {
                    throw new DuplicateRegistrationException("Phone number already registered: " + phoneNumberId);
                }
                throw new MetaApiException("Phone registration failed: " + responseBody, e.getStatusCode().value());
            }
            return null;
        }, true);
    }

    @Override
    public void subscribeWebhook(String wabaId, String accessToken, String webhookUrl, String verifyToken) {
        String url = graphUrl("/" + wabaId + "/subscribed_apps");
        Map<String, Object> body = Map.of(
                "subscribed_fields", List.of(
                        "messages",
                        "message_deliveries",
                        "message_reads",
                        "message_template_status_update")
        );
        executeWithRetry("subscribeWebhook", () -> {
            restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            return null;
        }, true);
    }

    @Override
    public MessageResponse sendTextMessage(String phoneNumberId, String to, String text, String accessToken) {
        String url = graphUrl("/" + phoneNumberId + "/messages");
        Map<String, Object> body = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "text",
                "text", Map.of("body", text)
        );
        return executeWithRetry("sendTextMessage", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public MessageResponse sendTemplateMessage(String phoneNumberId, String to, TemplateConfig template, String accessToken) {
        String url = graphUrl("/" + phoneNumberId + "/messages");
        Map<String, Object> templateBody = new HashMap<>();
        templateBody.put("name", template.getTemplateName());
        templateBody.put("language", Map.of("code", template.getLanguageCode()));
        if (template.getComponents() != null) {
            templateBody.put("components", template.getComponents());
        }
        Map<String, Object> body = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "template",
                "template", templateBody
        );
        return executeWithRetry("sendTemplateMessage", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public MessageResponse sendButtonMessage(String phoneNumberId, String to, String text,
                                             java.util.List<String> buttonTitles, String accessToken) {
        String url = graphUrl("/" + phoneNumberId + "/messages");

        java.util.List<Map<String, Object>> buttons = new java.util.ArrayList<>();
        if (buttonTitles != null) {
            int idx = 0;
            for (String title : buttonTitles) {
                if (title == null || title.isBlank()) continue;
                String trimmed = title.trim();
                if (trimmed.length() > 20) trimmed = trimmed.substring(0, 20); // Meta limit
                buttons.add(Map.of(
                        "type", "reply",
                        "reply", Map.of("id", "btn_" + idx, "title", trimmed)
                ));
                idx++;
                if (idx >= 3) break; // Meta allows max 3 buttons
            }
        }
        if (buttons.isEmpty()) {
            throw new MetaApiException("buttonMessage requires at least one non-blank button title", 400);
        }

        Map<String, Object> interactive = Map.of(
                "type", "button",
                "body", Map.of("text", text == null ? "" : text),
                "action", Map.of("buttons", buttons)
        );
        Map<String, Object> body = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "interactive",
                "interactive", interactive
        );
        return executeWithRetry("sendButtonMessage", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public MessageResponse sendMediaMessage(String phoneNumberId, String to, String mediaType,
                                            String mediaUrl, String caption, String accessToken) {
        if (mediaUrl == null || mediaUrl.isBlank()) {
            throw new MetaApiException("mediaMessage requires a mediaUrl", 400);
        }
        String type = (mediaType == null || mediaType.isBlank()) ? "image" : mediaType.toLowerCase();
        if (!java.util.Set.of("image", "video", "audio", "document").contains(type)) {
            throw new MetaApiException("Unsupported mediaType: " + mediaType, 400);
        }

        Map<String, Object> media = new HashMap<>();
        media.put("link", mediaUrl);
        // audio doesn't accept caption per Meta spec
        if (caption != null && !caption.isBlank() && !"audio".equals(type)) {
            media.put("caption", caption);
        }
        Map<String, Object> body = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", type,
                type, media
        );

        String url = graphUrl("/" + phoneNumberId + "/messages");
        return executeWithRetry("sendMediaMessage", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public String uploadMediaFromUrl(String phoneNumberId, String mediaUrl, String accessToken) {
        if (mediaUrl == null || mediaUrl.isBlank()) {
            throw new MetaApiException("uploadMediaFromUrl requires a mediaUrl", 400);
        }
        String cacheKey = phoneNumberId + ":" + mediaUrl;
        String cached = mediaIdCache.get(cacheKey);
        if (cached != null) return cached;

        return executeWithRetry("uploadMediaFromUrl", () -> {
            // 1. Download the URL bytes + content type.
            ResponseEntity<byte[]> dl = restTemplate.getForEntity(mediaUrl, byte[].class);
            if (!dl.getStatusCode().is2xxSuccessful() || dl.getBody() == null) {
                throw new MetaApiException("Failed to fetch mediaUrl: " + dl.getStatusCode(), dl.getStatusCode().value());
            }
            byte[] bytes = dl.getBody();
            MediaType ct = dl.getHeaders().getContentType();
            String mime = (ct != null) ? ct.toString() : guessMimeFromUrl(mediaUrl);

            // 2. Multipart POST to Meta's /media endpoint.
            String tail = mediaUrl.substring(mediaUrl.lastIndexOf('/') + 1).split("[?#]")[0];
            final String filename = tail.isBlank() ? "upload" : tail;

            org.springframework.core.io.ByteArrayResource resource = new org.springframework.core.io.ByteArrayResource(bytes) {
                @Override public String getFilename() { return filename; }
            };

            org.springframework.util.LinkedMultiValueMap<String, Object> form = new org.springframework.util.LinkedMultiValueMap<>();
            form.add("messaging_product", "whatsapp");
            form.add("type", mime);
            form.add("file", resource);

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.MULTIPART_FORM_DATA);
            headers.setBearerAuth(accessToken);
            HttpEntity<org.springframework.util.LinkedMultiValueMap<String, Object>> request = new HttpEntity<>(form, headers);

            String url = graphUrl("/" + phoneNumberId + "/media");
            ResponseEntity<String> resp = restTemplate.postForEntity(url, request, String.class);
            JsonNode node = objectMapper.readTree(resp.getBody());
            String id = node.path("id").asText(null);
            if (id == null || id.isBlank()) {
                throw new MetaApiException("Upload returned no media id: " + resp.getBody(), resp.getStatusCode().value());
            }
            mediaIdCache.put(cacheKey, id);
            return id;
        }, true);
    }

    /**
     * Authentication templates: Meta dictates the body and footer wording. We only
     * pick toggles. The required components are BODY (with add_security_recommendation),
     * an optional FOOTER (code_expiration_minutes), and BUTTONS with one OTP button.
     */
    private TemplateCreateResult createAuthenticationTemplate(String wabaId, CreateTemplatePayload p, String accessToken) {
        java.util.List<Map<String, Object>> components = new java.util.ArrayList<>();

        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("type", "BODY");
        body.put("add_security_recommendation", Boolean.TRUE.equals(p.addSecurityRecommendation()));
        components.add(body);

        if (p.codeExpirationMinutes() != null && p.codeExpirationMinutes() > 0) {
            int mins = Math.min(90, Math.max(1, p.codeExpirationMinutes()));
            Map<String, Object> footer = new java.util.LinkedHashMap<>();
            footer.put("type", "FOOTER");
            footer.put("code_expiration_minutes", mins);
            components.add(footer);
        }

        String label = (p.otpButtonText() == null || p.otpButtonText().isBlank())
                ? "Copy code" : p.otpButtonText().trim();
        Map<String, Object> otpBtn = Map.of(
                "type", "OTP",
                "otp_type", "COPY_CODE",
                "text", label
        );
        components.add(Map.of("type", "BUTTONS", "buttons", java.util.List.of(otpBtn)));

        Map<String, Object> payload = Map.of(
                "name", p.name(),
                "category", "AUTHENTICATION",
                "language", p.language(),
                "components", components
        );
        String url = graphUrl("/" + wabaId + "/message_templates");
        return executeWithRetry("createTemplate.auth", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(payload, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            if (node.has("error")) {
                throw new MetaApiException("createTemplate(AUTH) failed: " + node.path("error").path("message").asText(),
                        response.getStatusCode().value());
            }
            return new TemplateCreateResult(
                    node.path("id").asText(null),
                    node.path("status").asText("PENDING"));
        }, false);
    }

    @Override
    public String uploadResumableHandle(byte[] bytes, String mimeType, String accessToken) {
        if (bytes == null || bytes.length == 0) {
            throw new MetaApiException("uploadResumableHandle requires non-empty bytes", 400);
        }
        String appId = appProperties.getMeta().getAppId();
        if (appId == null || "placeholder".equals(appId)) {
            throw new MetaApiException("META_APP_ID is not configured", 500);
        }
        String mime = (mimeType == null || mimeType.isBlank()) ? "application/octet-stream" : mimeType;

        return executeWithRetry("uploadResumableHandle", () -> {
            // Step 1: open session.
            String sessionUrl = graphUrl("/" + appId + "/uploads")
                    + "?file_length=" + bytes.length
                    + "&file_type=" + java.net.URLEncoder.encode(mime, java.nio.charset.StandardCharsets.UTF_8)
                    + "&access_token=" + java.net.URLEncoder.encode(accessToken, java.nio.charset.StandardCharsets.UTF_8);
            ResponseEntity<String> sessionResp = restTemplate.postForEntity(sessionUrl, null, String.class);
            JsonNode sessionNode = objectMapper.readTree(sessionResp.getBody());
            String sessionId = sessionNode.path("id").asText(null);
            if (sessionId == null || sessionId.isBlank()) {
                throw new MetaApiException("uploads: no session id returned: " + sessionResp.getBody(),
                        sessionResp.getStatusCode().value());
            }

            // Step 2: stream bytes. Auth header uses "OAuth <token>" not Bearer per Meta's docs.
            HttpHeaders headers = new HttpHeaders();
            headers.set("Authorization", "OAuth " + accessToken);
            headers.set("file_offset", "0");
            headers.setContentType(MediaType.parseMediaType(mime));
            HttpEntity<byte[]> entity = new HttpEntity<>(bytes, headers);
            String uploadUrl = "https://graph.facebook.com/" + appProperties.getMeta().getGraphApiVersion()
                    + "/" + sessionId;
            ResponseEntity<String> uploadResp = restTemplate.postForEntity(uploadUrl, entity, String.class);
            JsonNode uploadNode = objectMapper.readTree(uploadResp.getBody());
            String handle = uploadNode.path("h").asText(null);
            if (handle == null || handle.isBlank()) {
                throw new MetaApiException("uploads: no handle returned: " + uploadResp.getBody(),
                        uploadResp.getStatusCode().value());
            }
            return handle;
        }, false);
    }

    @Override
    public String uploadMediaBytes(String phoneNumberId, byte[] bytes, String mimeType,
                                   String filename, String accessToken) {
        if (bytes == null || bytes.length == 0) {
            throw new MetaApiException("uploadMediaBytes requires non-empty bytes", 400);
        }
        String mime = (mimeType == null || mimeType.isBlank()) ? "application/octet-stream" : mimeType;
        String name = (filename == null || filename.isBlank()) ? "upload" : filename;

        return executeWithRetry("uploadMediaBytes", () -> {
            org.springframework.core.io.ByteArrayResource resource = new org.springframework.core.io.ByteArrayResource(bytes) {
                @Override public String getFilename() { return name; }
            };
            org.springframework.util.LinkedMultiValueMap<String, Object> form = new org.springframework.util.LinkedMultiValueMap<>();
            form.add("messaging_product", "whatsapp");
            form.add("type", mime);
            form.add("file", resource);

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.MULTIPART_FORM_DATA);
            headers.setBearerAuth(accessToken);
            HttpEntity<org.springframework.util.LinkedMultiValueMap<String, Object>> request = new HttpEntity<>(form, headers);

            String url = graphUrl("/" + phoneNumberId + "/media");
            ResponseEntity<String> resp = restTemplate.postForEntity(url, request, String.class);
            JsonNode node = objectMapper.readTree(resp.getBody());
            String id = node.path("id").asText(null);
            if (id == null || id.isBlank()) {
                throw new MetaApiException("Upload returned no media id: " + resp.getBody(), resp.getStatusCode().value());
            }
            return id;
        }, true);
    }

    @Override
    public MessageResponse sendMediaMessageById(String phoneNumberId, String to, String mediaType,
                                                String mediaId, String caption, String accessToken) {
        if (mediaId == null || mediaId.isBlank()) {
            throw new MetaApiException("sendMediaMessageById requires a mediaId", 400);
        }
        String type = (mediaType == null || mediaType.isBlank()) ? "image" : mediaType.toLowerCase();
        if (!java.util.Set.of("image", "video", "audio", "document").contains(type)) {
            throw new MetaApiException("Unsupported mediaType: " + mediaType, 400);
        }

        Map<String, Object> media = new HashMap<>();
        media.put("id", mediaId);
        if (caption != null && !caption.isBlank() && !"audio".equals(type)) {
            media.put("caption", caption);
        }
        Map<String, Object> body = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", type,
                type, media
        );

        String url = graphUrl("/" + phoneNumberId + "/messages");
        return executeWithRetry("sendMediaMessageById", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(body, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    private String guessMimeFromUrl(String url) {
        String lower = url.toLowerCase().split("[?#]")[0];
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".mp4")) return "video/mp4";
        if (lower.endsWith(".3gp")) return "video/3gpp";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".ogg")) return "audio/ogg";
        if (lower.endsWith(".aac")) return "audio/aac";
        if (lower.endsWith(".pdf")) return "application/pdf";
        return "application/octet-stream";
    }

    @Override
    public MessageResponse sendListMessage(String phoneNumberId, String to, String body,
                                           String buttonLabel, java.util.List<String> rowTitles,
                                           String accessToken) {
        if (rowTitles == null || rowTitles.isEmpty()) {
            throw new MetaApiException("listMessage requires at least one row", 400);
        }

        String trigger = (buttonLabel == null || buttonLabel.isBlank()) ? "Choose" : buttonLabel.trim();
        if (trigger.length() > 20) trigger = trigger.substring(0, 20); // Meta limit

        java.util.List<Map<String, Object>> rows = new java.util.ArrayList<>();
        int idx = 0;
        for (String title : rowTitles) {
            if (title == null || title.isBlank()) continue;
            String t = title.trim();
            if (t.length() > 24) t = t.substring(0, 24); // Meta row title limit
            rows.add(Map.of("id", "row_" + idx, "title", t));
            idx++;
            if (idx >= 10) break; // Meta cap
        }

        Map<String, Object> interactive = Map.of(
                "type", "list",
                "body", Map.of("text", body == null ? "" : body),
                "action", Map.of(
                        "button", trigger,
                        "sections", java.util.List.of(Map.of("rows", rows))
                )
        );
        Map<String, Object> payload = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "interactive",
                "interactive", interactive
        );
        String url = graphUrl("/" + phoneNumberId + "/messages");
        return executeWithRetry("sendListMessage", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(payload, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public MessageResponse sendLocationRequest(String phoneNumberId, String to, String prompt, String accessToken) {
        Map<String, Object> interactive = Map.of(
                "type", "location_request_message",
                "body", Map.of("text", prompt == null ? "Please share your location" : prompt),
                "action", Map.of("name", "send_location")
        );
        Map<String, Object> payload = Map.of(
                "messaging_product", "whatsapp",
                "to", to,
                "type", "interactive",
                "interactive", interactive
        );
        String url = graphUrl("/" + phoneNumberId + "/messages");
        return executeWithRetry("sendLocationRequest", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(payload, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            MessageResponse mr = new MessageResponse();
            mr.setMessageId(node.path("messages").path(0).path("id").asText());
            mr.setStatus("sent");
            return mr;
        }, true);
    }

    @Override
    public MediaDownload downloadMedia(String mediaId, String accessToken) {
        if (mediaId == null || mediaId.isBlank()) {
            throw new MetaApiException("downloadMedia requires a mediaId", 400);
        }
        return executeWithRetry("downloadMedia", () -> {
            // Step 1: get the signed url + mime.
            String metaUrl = graphUrl("/" + mediaId);
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(accessToken);
            ResponseEntity<String> meta = restTemplate.exchange(
                    metaUrl, HttpMethod.GET, new HttpEntity<>(headers), String.class);
            JsonNode node = objectMapper.readTree(meta.getBody());
            String signedUrl = node.path("url").asText(null);
            String mime = node.path("mime_type").asText("application/octet-stream");
            if (signedUrl == null || signedUrl.isBlank()) {
                throw new MetaApiException("downloadMedia: Meta returned no url for id " + mediaId,
                        meta.getStatusCode().value());
            }
            // Step 2: fetch bytes from the signed URL — auth still required.
            ResponseEntity<byte[]> bin = restTemplate.exchange(
                    signedUrl, HttpMethod.GET, new HttpEntity<>(headers), byte[].class);
            if (!bin.getStatusCode().is2xxSuccessful() || bin.getBody() == null) {
                throw new MetaApiException("downloadMedia: bytes fetch failed " + bin.getStatusCode(),
                        bin.getStatusCode().value());
            }
            return new MediaDownload(bin.getBody(), mime);
        }, true);
    }

    @Override
    public TemplateCreateResult createTemplate(String wabaId, CreateTemplatePayload p, String accessToken) {
        // Authentication has a fixed shape — short-circuit the regular components builder.
        if ("AUTHENTICATION".equalsIgnoreCase(p.category())) {
            return createAuthenticationTemplate(wabaId, p, accessToken);
        }
        java.util.List<Map<String, Object>> components = new java.util.ArrayList<>();

        String hf = p.headerFormat();
        if ("TEXT".equals(hf) && p.headerText() != null && !p.headerText().isBlank()) {
            Map<String, Object> header = new java.util.LinkedHashMap<>();
            header.put("type", "HEADER");
            header.put("format", "TEXT");
            header.put("text", p.headerText());
            // Headers can have at most one variable. If we detect {{1}} provide an example.
            if (p.headerText().contains("{{1}}")) {
                String hex = (p.variableExamples() != null && !p.variableExamples().isEmpty())
                        ? p.variableExamples().get(0) : "Sample";
                header.put("example", Map.of("header_text", java.util.List.of(hex)));
            }
            components.add(header);
        } else if (("IMAGE".equals(hf) || "VIDEO".equals(hf) || "DOCUMENT".equals(hf))
                && p.headerHandle() != null && !p.headerHandle().isBlank()) {
            Map<String, Object> header = new java.util.LinkedHashMap<>();
            header.put("type", "HEADER");
            header.put("format", hf);
            header.put("example", Map.of("header_handle", java.util.List.of(p.headerHandle())));
            components.add(header);
        }
        // Backward-compat: someone called with only headerText (no format) — assume TEXT.
        else if (hf == null && p.headerText() != null && !p.headerText().isBlank()) {
            Map<String, Object> header = new java.util.LinkedHashMap<>();
            header.put("type", "HEADER");
            header.put("format", "TEXT");
            header.put("text", p.headerText());
            if (p.headerText().contains("{{1}}")) {
                String hex = (p.variableExamples() != null && !p.variableExamples().isEmpty())
                        ? p.variableExamples().get(0) : "Sample";
                header.put("example", Map.of("header_text", java.util.List.of(hex)));
            }
            components.add(header);
        }

        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("type", "BODY");
        body.put("text", p.bodyText());
        if (p.variableExamples() != null && !p.variableExamples().isEmpty()) {
            // Meta wants a 2-D array: one outer per example pair, inner aligned with {{1}}, {{2}}…
            body.put("example", Map.of("body_text", java.util.List.of(p.variableExamples())));
        }
        components.add(body);

        boolean carouselNonEmpty = p.cards() != null && !p.cards().isEmpty();
        if (!carouselNonEmpty && p.footerText() != null && !p.footerText().isBlank()) {
            components.add(Map.of("type", "FOOTER", "text", p.footerText()));
        }

        // Carousel: each card is its own mini-template (image + body + 1 URL button).
        // When cards are present we skip footer + main buttons (Meta forbids combining).
        boolean hasCarousel = p.cards() != null && !p.cards().isEmpty();
        if (hasCarousel) {
            java.util.List<Map<String, Object>> metaCards = new java.util.ArrayList<>();
            for (Map<String, Object> card : p.cards()) {
                java.util.List<Map<String, Object>> cardComponents = new java.util.ArrayList<>();

                String handle = (String) card.get("headerHandle");
                if (handle != null && !handle.isBlank()) {
                    cardComponents.add(Map.of(
                            "type", "HEADER",
                            "format", "IMAGE",
                            "example", Map.of("header_handle", java.util.List.of(handle))));
                }

                String cardBody = (String) card.get("bodyText");
                if (cardBody != null && !cardBody.isBlank()) {
                    cardComponents.add(Map.of("type", "BODY", "text", cardBody));
                }

                String btnText = (String) card.get("buttonText");
                String btnUrl = (String) card.get("buttonUrl");
                if (btnText != null && !btnText.isBlank() && btnUrl != null && !btnUrl.isBlank()) {
                    Map<String, Object> btn = new java.util.LinkedHashMap<>();
                    btn.put("type", "URL");
                    btn.put("text", btnText);
                    btn.put("url", btnUrl);
                    cardComponents.add(Map.of("type", "BUTTONS",
                            "buttons", java.util.List.of(btn)));
                }

                metaCards.add(Map.of("components", cardComponents));
            }
            components.add(Map.of("type", "CAROUSEL", "cards", metaCards));
        }

        if (!hasCarousel && p.buttons() != null && !p.buttons().isEmpty()) {
            java.util.List<Map<String, Object>> btns = new java.util.ArrayList<>();
            for (Map<String, Object> b : p.buttons()) {
                String type = (String) b.get("type");
                Map<String, Object> out = new java.util.LinkedHashMap<>();
                if ("QUICK_REPLY".equals(type)) {
                    out.put("type", "QUICK_REPLY");
                    out.put("text", b.get("text"));
                } else if ("URL".equals(type)) {
                    out.put("type", "URL");
                    out.put("text", b.get("text"));
                    out.put("url", b.get("url"));
                    String url = String.valueOf(b.get("url"));
                    if (url.contains("{{1}}") && p.urlButtonExample() != null) {
                        out.put("example", java.util.List.of(p.urlButtonExample()));
                    }
                } else {
                    continue; // unknown type — skip silently for forward-compat
                }
                btns.add(out);
            }
            if (!btns.isEmpty()) {
                components.add(Map.of("type", "BUTTONS", "buttons", btns));
            }
        }

        Map<String, Object> payload = Map.of(
                "name", p.name(),
                "category", p.category(),
                "language", p.language(),
                "components", components
        );
        String url = graphUrl("/" + wabaId + "/message_templates");
        return executeWithRetry("createTemplate", () -> {
            ResponseEntity<String> response = restTemplate.postForEntity(url, buildJsonRequest(payload, accessToken), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            if (node.has("error")) {
                throw new MetaApiException("createTemplate failed: " + node.path("error").path("message").asText(),
                        response.getStatusCode().value());
            }
            return new TemplateCreateResult(
                    node.path("id").asText(null),
                    node.path("status").asText("PENDING"));
        }, false);
    }

    @Override
    public void deleteTemplate(String wabaId, String name, String accessToken) {
        String url = graphUrl("/" + wabaId + "/message_templates?name=" + name);
        executeWithRetry("deleteTemplate", () -> {
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(accessToken);
            HttpEntity<Void> request = new HttpEntity<>(headers);
            restTemplate.exchange(url, HttpMethod.DELETE, request, String.class);
            return null;
        }, false);
    }

    @Override
    public java.util.List<TemplateInfo> listTemplates(String wabaId, String accessToken) {
        String url = graphUrl("/" + wabaId + "/message_templates?fields=id,name,language,category,status,rejected_reason&limit=200");
        return executeWithRetry("listTemplates", () -> {
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(accessToken);
            ResponseEntity<String> response = restTemplate.exchange(url, HttpMethod.GET, new HttpEntity<>(headers), String.class);
            JsonNode root = objectMapper.readTree(response.getBody());
            JsonNode data = root.path("data");
            java.util.List<TemplateInfo> out = new java.util.ArrayList<>();
            if (data.isArray()) {
                for (JsonNode n : data) {
                    out.add(new TemplateInfo(
                            n.path("id").asText(null),
                            n.path("name").asText(null),
                            n.path("language").asText(null),
                            n.path("category").asText(null),
                            n.path("status").asText(null),
                            n.path("rejected_reason").asText(null)));
                }
            }
            return out;
        }, false);
    }

    @Override
    public String fetchUserEmail(String accessToken) {
        String url = graphUrl("/me?fields=email");
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(accessToken);
            ResponseEntity<String> response = restTemplate.exchange(
                    url, HttpMethod.GET, new HttpEntity<>(headers), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            String email = node.path("email").asText(null);
            log.info("[META_API] operation=fetchUserEmail status={} ", email != null ? "FOUND" : "ABSENT");
            return (email == null || email.isBlank()) ? null : email;
        } catch (Exception e) {
            log.info("[META_API] operation=fetchUserEmail status=SKIPPED reason={}", e.getMessage());
            return null;
        }
    }

    @Override
    public String fetchBusinessName(String wabaId, String accessToken) {
        String url = graphUrl("/" + wabaId + "?fields=name");
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(accessToken);
            ResponseEntity<String> response = restTemplate.exchange(
                    url, HttpMethod.GET, new HttpEntity<>(headers), String.class);
            JsonNode node = objectMapper.readTree(response.getBody());
            String name = node.path("name").asText(null);
            log.info("[META_API] operation=fetchBusinessName status={}", name != null ? "FOUND" : "ABSENT");
            return (name == null || name.isBlank()) ? null : name;
        } catch (Exception e) {
            log.info("[META_API] operation=fetchBusinessName status=SKIPPED reason={}", e.getMessage());
            return null;
        }
    }

    private HttpEntity<String> buildJsonRequest(Object body, String accessToken) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (accessToken != null) {
            headers.setBearerAuth(accessToken);
        }
        try {
            return new HttpEntity<>(objectMapper.writeValueAsString(body), headers);
        } catch (Exception e) {
            throw new IllegalStateException("Cannot serialize request body", e);
        }
    }

    @FunctionalInterface
    private interface MetaCall<T> {
        T call() throws Exception;
    }

    private <T> T executeWithRetry(String operation, MetaCall<T> call, boolean retryOnError) {
        Exception lastException = null;
        for (int attempt = 0; attempt <= MAX_RETRIES; attempt++) {
            long start = System.currentTimeMillis();
            try {
                T result = call.call();
                long latency = System.currentTimeMillis() - start;
                log.info("[META_API] operation={} attempt={} status=SUCCESS latencyMs={}", operation, attempt, latency);
                return result;
            } catch (TokenExpiredException | DuplicateRegistrationException e) {
                // Non-retryable
                throw (RuntimeException) e;
            } catch (Exception e) {
                long latency = System.currentTimeMillis() - start;
                log.warn("[META_API] operation={} attempt={} status=FAILED latencyMs={} error={}", operation, attempt, latency, e.getMessage());
                lastException = e;
                if (!retryOnError || attempt == MAX_RETRIES) break;
                try {
                    Thread.sleep(BACKOFF_MS[attempt]);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
        }
        if (lastException instanceof RuntimeException re) throw re;
        throw new MetaApiException("Meta API call failed after retries: " + operation, 502);
    }
}
