package com.smartx.metaprovider.media;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * No-op implementation of MediaStore used until a real storage backend
 * (e.g. local disk, S3) is wired up.
 *
 * InboxActionService already wraps mediaStore.save() in a try/catch and
 * logs a warning on failure, so dropping bytes here is safe for development.
 */
@Slf4j
@Component
public class NoOpMediaStore implements MediaStore {

    @Override
    public void save(UUID messageId, byte[] bytes, String mimeType) {
        log.debug("[MEDIA_STORE] NoOp — media not persisted locally for messageId={} mimeType={} size={}b",
                messageId, mimeType, bytes != null ? bytes.length : 0);
    }
}
