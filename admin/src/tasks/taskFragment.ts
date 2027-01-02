import { gql } from "@apollo/client";

import { taskSkipReasonFragment } from "./enums/TaskStatusChip";

export const taskFragment = gql`
    fragment TaskItem on Task {
        name
        frequency
        intervalMinutes
        time
        weekday
        timeZone
        status
        skipReason {
            ...TaskSkipReason
        }
        isStopping
        startedAt
        nextRunAt
    }
    ${taskSkipReasonFragment}
`;
