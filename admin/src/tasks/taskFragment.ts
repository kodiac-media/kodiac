import { gql } from "@apollo/client";

export const taskFragment = gql`
    fragment TaskItem on Task {
        name
        frequency
        intervalMinutes
        time
        weekday
        timeZone
        status
        isStopping
        startedAt
        nextRunAt
    }
`;
