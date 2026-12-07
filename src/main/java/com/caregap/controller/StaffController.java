package com.caregap.controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.caregap.model.StaffProfile;
import com.caregap.repository.StaffUserRepository;

@RestController
@RequestMapping("/api/staff")
public class StaffController {

    private final StaffUserRepository staffUserRepository;

    public StaffController(StaffUserRepository staffUserRepository) {
        this.staffUserRepository = staffUserRepository;
    }

    @GetMapping("/doctors")
    public List<StaffProfile> getDoctors() {
        return staffUserRepository.findAll().stream()
                .filter(u -> u.isActive() && "DOCTOR".equalsIgnoreCase(u.getRole()))
                .map(StaffProfile::from)
                .toList();
    }
}
