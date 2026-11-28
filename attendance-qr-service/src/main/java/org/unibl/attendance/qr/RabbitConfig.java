package org.unibl.attendance.qr;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class RabbitConfig {

    @Bean
    public TopicExchange attendanceExchange() {
        return new TopicExchange("attendance.exchange", true, false);
    }

    @Bean
    public Queue attendanceRecordedQueue() {
        return new Queue("attendance.recorded.queue", true);
    }

    @Bean
    public Binding attendanceBinding(Queue attendanceRecordedQueue, TopicExchange attendanceExchange) {
        return BindingBuilder.bind(attendanceRecordedQueue).to(attendanceExchange).with("attendance.recorded");
    }

    @Bean
    public MessageConverter jsonMessageConverter() {
        return new Jackson2JsonMessageConverter();
    }
}
