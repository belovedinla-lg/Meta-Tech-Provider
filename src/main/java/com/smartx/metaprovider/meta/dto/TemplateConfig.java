package com.smartx.metaprovider.meta.dto;

import lombok.Data;
import java.util.List;
import java.util.Map;

@Data
public class TemplateConfig {
    private String templateName;
    private String languageCode;
    private List<Map<String, Object>> components;
}
