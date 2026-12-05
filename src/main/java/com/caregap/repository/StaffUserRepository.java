package com.caregap.repository;

import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import com.caregap.model.StaffUser;

@Repository
public class StaffUserRepository {

    private final JdbcTemplate jdbcTemplate;

    public StaffUserRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private final RowMapper<StaffUser> rowMapper = (rs, rowNum) -> {
        StaffUser user = new StaffUser();
        user.setId(rs.getLong("id"));
        user.setFullName(rs.getString("full_name"));
        user.setEmail(rs.getString("email"));
        user.setPasswordHash(rs.getString("password_hash"));
        user.setRole(rs.getString("role"));
        user.setActive(rs.getBoolean("active"));
        return user;
    };

    public Optional<StaffUser> findByEmail(String email) {
        return jdbcTemplate.query(
                """
                SELECT id, full_name, email, password_hash, role, active
                FROM staff_users
                WHERE LOWER(email) = LOWER(?)
                """,
                rowMapper,
                email.trim()
        ).stream().findFirst();
    }

    public boolean existsByEmail(String email) {
        Boolean exists = jdbcTemplate.queryForObject(
                """
                SELECT EXISTS (
                    SELECT 1 FROM staff_users WHERE LOWER(email) = LOWER(?)
                )
                """,
                Boolean.class,
                email.trim()
        );
        return Boolean.TRUE.equals(exists);
    }

    public Optional<StaffUser> findById(Long id) {
        return jdbcTemplate.query(
                """
                SELECT id, full_name, email, password_hash, role, active
                FROM staff_users
                WHERE id = ?
                """,
                rowMapper,
                id
        ).stream().findFirst();
    }

    public long count() {
        Long count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM staff_users",
                Long.class
        );
        return count == null ? 0L : count;
    }

    public StaffUser save(StaffUser user) {
        return jdbcTemplate.queryForObject(
                """
                INSERT INTO staff_users
                    (full_name, email, password_hash, role, active)
                VALUES (?, ?, ?, ?, ?)
                RETURNING id, full_name, email, password_hash, role, active
                """,
                rowMapper,
                user.getFullName(),
                user.getEmail().trim(),
                user.getPasswordHash(),
                user.getRole(),
                user.isActive()
        );
    }

    public java.util.List<StaffUser> findAll() {
        return jdbcTemplate.query(
                """
            SELECT id, full_name, email, password_hash, role, active
            FROM staff_users
            ORDER BY id
            """,
                rowMapper
        );
    }

    public boolean delete(Long id) {
        String sql = "DELETE FROM staff_users WHERE id = ?";
        int rows = jdbcTemplate.update(sql, id);
        return rows > 0;
    }

}
