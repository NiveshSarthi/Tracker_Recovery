import Dashboard from './pages/Dashboard';
import MyTasks from './pages/MyTasks';
import ProjectBoard from './pages/ProjectBoard';
import NewTask from './pages/NewTask';
import NewProject from './pages/NewProject';
import Projects from './pages/Projects';
import __Layout from './Layout.jsx';


export const PAGES = {
    "Dashboard": Dashboard,
    "MyTasks": MyTasks,
    "ProjectBoard": ProjectBoard,
    "NewTask": NewTask,
    "NewProject": NewProject,
    "Projects": Projects,
}

export const pagesConfig = {
    mainPage: "Dashboard",
    Pages: PAGES,
    Layout: __Layout,
};