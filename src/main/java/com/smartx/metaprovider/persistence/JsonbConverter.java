package com.smartx.metaprovider.persistence;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import org.postgresql.util.PGobject;

import java.sql.SQLException;
import java.util.Map;

/**
 * JPA AttributeConverter for PostgreSQL jsonb columns containing a JSON object.
 * Returns PGobject so the JDBC driver correctly binds the value as jsonb.
 */
@Converter
public class JsonbConverter implements AttributeConverter<Map<String, Object>, PGobject> {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Override
    public PGobject convertToDatabaseColumn(Map<String, Object> attribute) {
        try {
            PGobject pg = new PGobject();
            pg.setType("jsonb");
            pg.setValue(attribute == null ? "{}" : MAPPER.writeValueAsString(attribute));
            return pg;
        } catch (SQLException | com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalArgumentException("Cannot convert map to jsonb", e);
        }
    }

    @Override
    public Map<String, Object> convertToEntityAttribute(PGobject dbData) {
        if (dbData == null || dbData.getValue() == null || dbData.getValue().isBlank()) {
            return Map.of();
        }
        try {
            return MAPPER.readValue(dbData.getValue(), new TypeReference<>() {});
        } catch (Exception e) {
            throw new IllegalArgumentException("Cannot parse jsonb to map", e);
        }
    }
}
