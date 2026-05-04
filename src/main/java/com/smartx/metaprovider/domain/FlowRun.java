package com.smartx.metaprovider.domain;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "flow_run")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class FlowRun {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "conversation_id", nullable = false)
    private Conversation conversation;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "workflow_id", nullable = false)
    private Workflow workflow;

    @Column(name = "current_step_index", nullable = false)
    @Builder.Default
    private int currentStepIndex = 0;

    @Column(name = "current_node_id")
    private String currentNodeId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "captured_vars", columnDefinition = "jsonb", nullable = false)
    @Builder.Default
    private Map<String, Object> capturedVars = new HashMap<>();

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private FlowRunStatus status = FlowRunStatus.RUNNING;

    @Column(name = "awaiting_var_name")
    private String awaitingVarName;

    @Column(name = "last_step_at", nullable = false)
    @Builder.Default
    private Instant lastStepAt = Instant.now();

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "resume_at")
    private Instant resumeAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
