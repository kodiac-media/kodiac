import { Header, UserHeaderItem } from "@dextinity/cms-admin";

import { useAdminLanguage } from "./adminLanguage/AdminLanguageContext";
import { AdminLanguageSelect } from "./adminLanguage/AdminLanguageSelect";
import logo from "./logo-dark.svg";

export function MasterHeader() {
    const { language, languages, setLanguage } = useAdminLanguage();

    return (
        <Header logo={<img src={logo} alt="Kodiac" height={34} />}>
            {languages.length > 1 && <AdminLanguageSelect languages={languages} value={language} onChange={setLanguage} />}
            <UserHeaderItem />
        </Header>
    );
}
