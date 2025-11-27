import Dashboard from './pages/Dashboard';
import MyTasks from './pages/MyTasks';
import ProjectBoard from './pages/ProjectBoard';
import NewTask from './pages/NewTask';
import NewProject from './pages/NewProject';
import Projects from './pages/Projects';
import TaskDetail from './pages/TaskDetail';
import Team from './pages/Team';
import Calendar from './pages/Calendar';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Profile from './pages/Profile';
import __Layout from './Layout.jsx';


export const PAGES = {
    "Dashboard": Dashboard,
    "MyTasks": MyTasks,
    "ProjectBoard": ProjectBoard,
    "NewTask": NewTask,
    "NewProject": NewProject,
    "Projects": Projects,
    "TaskDetail": TaskDetail,
    "Team": Team,
    "Calendar": Calendar,
    "Reports": Reports,
    "Settings": Settings,
    "Profile": Profile,
}

export const pagesConfig = {
    mainPage: "Dashboard",
    Pages: PAGES,
    Layout: __Layout,
};