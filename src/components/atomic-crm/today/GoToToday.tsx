import { Navigate } from "react-router";

// The home page is the Today screen: tasks first, not deal progress.
export const GoToToday = () => <Navigate to="/today" replace />;
