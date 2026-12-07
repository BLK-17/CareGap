package com.caregap;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.ZoneOffset;
import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class CareTaskRepository {

    private final JdbcTemplate jdbcTemplate;

    public CareTaskRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private final RowMapper<CareTask> rowMapper = (rs, rowNum) -> {
        CareTask task = new CareTask();

        task.setId(rs.getLong("id"));
        task.setPatientReference(rs.getString("patient_reference"));
        task.setTaskTitle(rs.getString("task_title"));
        task.setDescription(rs.getString("description"));
        task.setPriority(rs.getString("priority"));
        task.setStatus(rs.getString("status"));

        Date dueDate = rs.getDate("due_date");
        if (dueDate != null) {
            task.setDueDate(dueDate.toLocalDate());
        }

        task.setReferralRequired(rs.getBoolean("referral_required"));

        long docId = rs.getLong("assigned_doctor_id");
        if (!rs.wasNull()) {
            task.setAssignedDoctorId(docId);
            task.setAssignedDoctorName(rs.getString("assigned_doctor_name"));
        }

        Timestamp createdAt = rs.getTimestamp("created_at");
        if (createdAt != null) {
            task.setCreatedAt(
                    createdAt.toInstant().atOffset(ZoneOffset.UTC)
            );
        }

        Timestamp updatedAt = rs.getTimestamp("updated_at");
        if (updatedAt != null) {
            task.setUpdatedAt(
                    updatedAt.toInstant().atOffset(ZoneOffset.UTC)
            );
        }

        return task;
    };

    public List<CareTask> findAll() {
        String sql = """
            SELECT t.*, u.full_name AS assigned_doctor_name
            FROM care_tasks t
            LEFT JOIN staff_users u ON t.assigned_doctor_id = u.id
            ORDER BY t.id
            """;
        return jdbcTemplate.query(sql, rowMapper);
    }

    public CareTask save(CareTask task) {
        String sql = """
            INSERT INTO care_tasks
                (patient_reference, task_title, description,
                priority, status, due_date, referral_required, assigned_doctor_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            RETURNING id
            """;

        Long newId = jdbcTemplate.queryForObject(
                sql,
                Long.class,
                task.getPatientReference(),
                task.getTaskTitle(),
                task.getDescription(),
                task.getPriority() == null ? "MEDIUM" : task.getPriority(),
                task.getStatus() == null ? "PENDING" : task.getStatus(),
                task.getDueDate() == null
                ? null
                : Date.valueOf(task.getDueDate()),
                task.isReferralRequired(),
                task.getAssignedDoctorId()
        );

        return findById(newId);
    }

    public CareTask findById(Long id) {
        String sql = """
            SELECT t.*, u.full_name AS assigned_doctor_name
            FROM care_tasks t
            LEFT JOIN staff_users u ON t.assigned_doctor_id = u.id
            WHERE t.id = ?
            """;
        return jdbcTemplate.query(
                sql,
                rowMapper,
                id
        ).stream().findFirst().orElse(null);
    }

    public CareTask update(Long id, CareTask task) {
        String sql = """
        UPDATE care_tasks
        SET patient_reference = ?,
            task_title = ?,
            description = ?,
            priority = ?,
            status = ?,
            due_date = ?,
            referral_required = ?,
            assigned_doctor_id = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        RETURNING id
        """;

        jdbcTemplate.update(
                sql,
                task.getPatientReference(),
                task.getTaskTitle(),
                task.getDescription(),
                task.getPriority() == null ? "MEDIUM" : task.getPriority(),
                task.getStatus() == null ? "PENDING" : task.getStatus(),
                task.getDueDate() == null
                ? null
                : java.sql.Date.valueOf(task.getDueDate()),
                task.isReferralRequired(),
                task.getAssignedDoctorId(),
                id
        );

        return findById(id);
    }

    public CareTask cancel(Long id) {
        String sql = """
        UPDATE care_tasks
        SET status = 'CANCELLED',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        RETURNING id
        """;

        jdbcTemplate.update(sql, id);
        return findById(id);
    }

    public boolean delete(Long id) {
        String sql = "DELETE FROM care_tasks WHERE id = ?";
        int rows = jdbcTemplate.update(sql, id);
        return rows > 0;
    }
}
