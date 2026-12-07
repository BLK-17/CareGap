package com.caregap;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.caregap.model.StaffUser;
import com.caregap.repository.StaffUserRepository;

@RestController
@RequestMapping("/api/tasks")
public class CareTaskController {

    private final CareTaskRepository repository;
    private final StaffUserRepository staffUserRepository;

    public CareTaskController(CareTaskRepository repository, StaffUserRepository staffUserRepository) {
        this.repository = repository;
        this.staffUserRepository = staffUserRepository;
    }

    private String getCurrentRole(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return "";
        }
        String email = (String) authentication.getPrincipal();
        StaffUser user = staffUserRepository.findByEmail(email).orElse(null);
        return user != null ? user.getRole() : "";
    }

    private Long validateAndGetDoctorId(Object doctorIdObj) {
        if (doctorIdObj == null) {
            return null;
        }
        Long doctorId = null;
        if (doctorIdObj instanceof Number num) {
            doctorId = num.longValue();
        } else if (doctorIdObj instanceof String str && !str.isBlank()) {
            try {
                doctorId = Long.parseLong(str.trim());
            } catch (NumberFormatException e) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid assignedDoctorId format");
            }
        }
        if (doctorId != null) {
            Optional<StaffUser> doctorOpt = staffUserRepository.findById(doctorId);
            if (doctorOpt.isEmpty() || !doctorOpt.get().isActive() || !"DOCTOR".equalsIgnoreCase(doctorOpt.get().getRole())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Assigned doctor must be an active user with role DOCTOR");
            }
        }
        return doctorId;
    }

    @GetMapping
    public List<CareTask> getAllTasks() {
        return repository.findAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CareTask createTask(@RequestBody Map<String, Object> body, Authentication authentication) {
        String role = getCurrentRole(authentication);
        if (!"ADMIN".equals(role) && !"DOCTOR".equals(role) && !"COORDINATOR".equals(role)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
        }

        String patientReference
                = body.get("patientReference") instanceof String value
                ? value.trim() : "";

        String taskTitle
                = body.get("taskTitle") instanceof String value
                ? value.trim() : "";

        if (patientReference.isBlank() || taskTitle.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "patientReference and taskTitle are required"
            );
        }

        CareTask task = new CareTask();
        task.setPatientReference(patientReference);
        task.setTaskTitle(taskTitle);

        Object description = body.get("description");
        if (description instanceof String value) {
            task.setDescription(value);
        }

        Object priority = body.get("priority");
        if (priority instanceof String value) {
            task.setPriority(value.toUpperCase());
        }

        Object dueDate = body.get("dueDate");
        if (dueDate instanceof String value && !value.isBlank()) {
            try {
                task.setDueDate(java.time.LocalDate.parse(value));
            } catch (java.time.format.DateTimeParseException ex) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "dueDate must use YYYY-MM-DD format"
                );
            }
        }

        Object referralRequired = body.get("referralRequired");
        if (referralRequired instanceof Boolean value) {
            task.setReferralRequired(value);
        }

        task.setAssignedDoctorId(validateAndGetDoctorId(body.get("assignedDoctorId")));

        return repository.save(task);
    }

    @GetMapping("/{id}")
    public CareTask getTaskById(@PathVariable Long id) {
        CareTask task = repository.findById(id);

        if (task == null) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Task not found with ID: " + id
            );
        }

        return task;
    }

    @PutMapping("/{id}")
    public CareTask updateTask(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body,
            Authentication authentication) {

        CareTask existingTask = repository.findById(id);
        if (existingTask == null) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Task not found with ID: " + id
            );
        }

        String role = getCurrentRole(authentication);

        if ("REFERRAL_STAFF".equals(role)) {
            if (!existingTask.isReferralRequired()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Referral staff can only update tasks where referralRequired is true");
            }
        } else if ("SCHEDULER".equals(role)) {
            if (body.containsKey("priority")) {
                Object p = body.get("priority");
                String newPriority = p instanceof String val ? val.toUpperCase() : "MEDIUM";
                if (!newPriority.equals(existingTask.getPriority())) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Scheduler cannot modify task priority");
                }
            }
            if (body.containsKey("referralRequired")) {
                Object r = body.get("referralRequired");
                boolean newRef = r instanceof Boolean val ? val : false;
                if (newRef != existingTask.isReferralRequired()) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Scheduler cannot modify referral status");
                }
            }
            if (body.containsKey("patientReference")) {
                Object pr = body.get("patientReference");
                String newPr = pr instanceof String val ? val.trim() : "";
                if (!newPr.equals(existingTask.getPatientReference())) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Scheduler cannot modify patient reference");
                }
            }
            if (body.containsKey("taskTitle")) {
                Object tt = body.get("taskTitle");
                String newTt = tt instanceof String val ? val.trim() : "";
                if (!newTt.equals(existingTask.getTaskTitle())) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Scheduler cannot modify task title");
                }
            }
            if (body.containsKey("assignedDoctorId")) {
                Long newDoc = validateAndGetDoctorId(body.get("assignedDoctorId"));
                Long oldDoc = existingTask.getAssignedDoctorId();
                if ((newDoc == null && oldDoc != null) || (newDoc != null && !newDoc.equals(oldDoc))) {
                    throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Scheduler cannot modify assigned doctor");
                }
            }
        } else if (!"ADMIN".equals(role) && !"DOCTOR".equals(role) && !"COORDINATOR".equals(role)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied");
        }

        String patientReference = existingTask.getPatientReference();
        if (body.containsKey("patientReference") && body.get("patientReference") instanceof String value) {
            patientReference = value.trim();
        }

        String taskTitle = existingTask.getTaskTitle();
        if (body.containsKey("taskTitle") && body.get("taskTitle") instanceof String value) {
            taskTitle = value.trim();
        }

        if (patientReference.isBlank() || taskTitle.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "patientReference and taskTitle are required"
            );
        }

        CareTask task = new CareTask();
        task.setPatientReference(patientReference);
        task.setTaskTitle(taskTitle);

        if (body.containsKey("description")) {
            Object description = body.get("description");
            task.setDescription(description instanceof String value ? value : null);
        } else {
            task.setDescription(existingTask.getDescription());
        }

        if (body.containsKey("priority")) {
            Object priority = body.get("priority");
            task.setPriority(priority instanceof String value ? value.toUpperCase() : existingTask.getPriority());
        } else {
            task.setPriority(existingTask.getPriority());
        }

        if (body.containsKey("status")) {
            Object status = body.get("status");
            task.setStatus(status instanceof String value ? value.toUpperCase() : existingTask.getStatus());
        } else {
            task.setStatus(existingTask.getStatus());
        }

        if (body.containsKey("dueDate")) {
            Object dueDate = body.get("dueDate");
            if (dueDate instanceof String value && !value.isBlank()) {
                try {
                    task.setDueDate(java.time.LocalDate.parse(value));
                } catch (java.time.format.DateTimeParseException ex) {
                    throw new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "dueDate must use YYYY-MM-DD format"
                    );
                }
            } else {
                task.setDueDate(null);
            }
        } else {
            task.setDueDate(existingTask.getDueDate());
        }

        if (body.containsKey("referralRequired")) {
            Object referralRequired = body.get("referralRequired");
            task.setReferralRequired(referralRequired instanceof Boolean value ? value : existingTask.isReferralRequired());
        } else {
            task.setReferralRequired(existingTask.isReferralRequired());
        }

        if (body.containsKey("assignedDoctorId")) {
            task.setAssignedDoctorId(validateAndGetDoctorId(body.get("assignedDoctorId")));
        } else {
            task.setAssignedDoctorId(existingTask.getAssignedDoctorId());
        }

        CareTask updatedTask = repository.update(id, task);

        return updatedTask;
    }

    @DeleteMapping("/{id}")
    public Map<String, String> deleteTask(@PathVariable Long id, Authentication authentication) {
        String role = getCurrentRole(authentication);
        if (!"ADMIN".equals(role)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only administrators can delete tasks");
        }

        boolean deleted = repository.delete(id);

        if (!deleted) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Task not found with ID: " + id
            );
        }

        return Map.of(
                "message", "Task deleted successfully",
                "id", String.valueOf(id)
        );
    }
}
