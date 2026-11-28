package org.unibl.attendance.analytics;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

@Component
public class AttendanceEventListener {

    private static final Logger log = LoggerFactory.getLogger(AttendanceEventListener.class);

    @RabbitListener(queues = "attendance.recorded.queue")
    public void onAttendanceRecorded(Map<String, Object> event) {
        log.info("Primljen asinhroni događaj evidencije prisustva: {}", event.get("recordId"));
    }
}
