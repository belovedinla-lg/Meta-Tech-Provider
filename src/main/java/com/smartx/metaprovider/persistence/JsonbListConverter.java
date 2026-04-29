package com.smartx.metaprovider.persistence;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.List;
import java.util.Map;

/**
 * JPA AttributeConverter for PostgreSQL jsonb columns containing a JSON array.
 *
 * Uses the same reflection-based PGobject approach as JsonbConverter to avoid
 * a compile-time dependency on the PostgreSQL driver (scope=runtime in pom.xml).
 */
@Converter
public class JsonbListConverter implements AttributeConverter<List<Map<String, Object>>, Object> {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Override
    public Object convertToDatabaseColumn(List<Map<String, Object>> attribute) {
        String json = "[]";
        if (attribute != null) {
            try {
                json = MAPPER.writeValueAsString(attribute);
            } catch (Exception e) {
                throw new IllegalArgumentException("Cannot convert list to JSON", e);
            }
        }
        return JsonbConverter.buildPgObject(json);
    }

    @Override
    public List<Map<String, Object>> convertToEntityAttribute(Object dbData) {
        if (dbData == null) return List.of();
        String raw = JsonbConverter.extractString(dbData);
        if (raw == null || raw.isBlank()) return List.of();
        try {
            return MAPPER.readValue(raw, new TypeReference<>() {});
        } catch (Exception e) {
            throw new IllegalArgumentException("Cannot parse JSON to list", e);
        }
    }
}
