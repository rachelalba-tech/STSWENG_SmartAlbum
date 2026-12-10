*** Settings ***
Documentation     testplan 7 - analysis buttons on an account with no photos (seeded user "empty" in run-browser.mjs).
Resource          account.resource
Suite Setup       Open Logged Out
Suite Teardown    Close All Browsers
Test Teardown     Run Keyword If Test Failed    Capture Page Screenshot

*** Test Cases ***
User Gets A Message When There Are No Photos To Analyse
    [Documentation]    Each button reports that nothing was found, and no flagged photos are listed.
    [Tags]    TC7
    [Template]    Analysis Button Should Report Nothing Found
    # word in the button    message shown for an empty library
    duplicate               No exact duplicate photos found
    similar                 No visually similar photos found
    quality                 No low-quality photos found

Analysis Asks The User To Upload Photos First
    [Documentation]    The plan expects a prompt to upload photos first.
    ...                DEFECT: the app only says "No ... photos found".
    [Tags]    TC7    known-bug
    Open Photos As Empty User
    Click Analysis Button    duplicate
    Wait Until Page Contains    ${NO_PHOTOS_TEXT}
    [Teardown]    Log Out If Logged In

Recommend Best Photos Button Exists
    [Tags]    TC7    known-bug
    Open Photos As Empty User
    Page Should Contain Element    xpath://button[contains(translate(normalize-space(.), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'best')]
    [Teardown]    Log Out If Logged In

*** Keywords ***
Open Photos As Empty User
    Go To Login Page
    Log In With    empty    ${PASSWORD}
    Wait Until Page Contains    Photo albums
    Go To    ${ALBUMS_URL}/#/photos
    Wait Until Element Is Visible    css:.pg-subtitle
    Element Should Contain    css:.pg-subtitle    0 uploaded photos

Click Analysis Button
    [Arguments]    ${word}
    Click Button    xpath://button[contains(translate(normalize-space(.), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), '${word}')]

Analysis Button Should Report Nothing Found
    [Arguments]    ${word}    ${message}
    Open Photos As Empty User
    Click Analysis Button    ${word}
    Wait Until Page Contains    ${message}
    Count Equals    css:.pg-tile    0
    [Teardown]    Log Out If Logged In
