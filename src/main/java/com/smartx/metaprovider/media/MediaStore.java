package com.smartx.metaprovider.media;

import java.util.UUID;

/**
 * Stub interface for media storage.
 * TODO: Implement when media feature is complete.
 */
public interface MediaStore {
    void save(UUID messageId, byte[] bytes, String mimeType);
}
