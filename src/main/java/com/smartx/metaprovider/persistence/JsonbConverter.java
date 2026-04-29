package com.smartx.metaprovider.persistence;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.Map;

/**
 * JPA AttributeConverter for PostgreSQL jsonb columns containing a JSON object.
 *
 * Hibernate 6 sends the value as a plain varchar by default, which PostgreSQL
 * rejects for jsonb columns. We use reflection to create a PGobject at runtime
 * (the driver is on the classpath at runtime but declared as scope=runtime in
 * pom.xml, so we cannot import it directly).
 */
@Converter
public class JsonbConverter implements AttributeConverter<Map<String, Object>, Object> {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Override
    public Object convertToDatabaseColumn(Map<String, Object> attribute) {
        String json = "{}";
        if (attribute != null) {
            try {
                json = MAPPER.writeValueAsString(attribute);
            } catch (Exception e) {
                throw new IllegalArgumentException("Cannot convert map to JSON", e);
            }
        }
        return buildPgObject(json);
    }

    @Override
    public Map<String, Object> convertToEntityAttribute(Object dbData) {
        if (dbData == null) return Map.of();
        String raw = extractString(dbData);
        if (raw == null || raw.isBlank()) return Map.of();
        try {
            return MAPPER.readValue(raw, new TypeReference<>() {});
        } catch (Exception e) {
            throw new IllegalArgumentException("Cannot parse JSON to map", e);
        }
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    /**
     * Creates a org.postgresql.util.PGobject via reflection so we don't need
     * a compile-time dependency on the PostgreSQL driver.
     */
    static Object buildPgObject(String json) {
        try {
            Class<?> pgObjectClass = Class.forName("org.postgresql.util.PGobject");
            Object pgObject = pgObjectClass.getDeclaredConstructor().newInstance();
            pgObjectClass.getMethod("setType", String.class).invoke(pgObject, "jsonb");
            pgObjectClass.getMethod("setValue", String.class).invoke(pgObject, json);
            return pgObject;
        } catch (Exception e) {
            // Fallback: return the raw string (works for H2 in tests)
            return json;
        }
    }

    static String extractString(Object dbData) {
        if (dbData instanceof String s) return s;
        try {
            // PGobject.getValue()
            return (String) dbData.getClass().getMethod("getValue").invoke(dbData);
        } catch (Exception e) {
            return dbData.toString();
        }
    }
}
