*** Settings ***
Resource          album.resource
Suite Setup       Open Smart Album
Suite Teardown    Close All Browsers
Test Teardown     Run Keyword If Test Failed    Capture Page Screenshot

*** Test Cases ***
Admin Grants And Revokes Photo Contribution Access
    [Tags]    US-24
    ${album}=    Unique Album Name
    Create Album    ${album}
    Open Album    ${album}
    Click Button    Manage album access
    Wait Until Page Contains    No contributors yet.
    Input Text    css:section[aria-label="Album access"] input    contributor
    Click Button    Grant access
    Wait Until Element Is Visible    css:[aria-label="Revoke access for contributor"]
    Switch User    contributor
    Open Album    ${album}
    Page Should Contain    Shared album.
    Page Should Not Contain Button    Manage album access
    Go To Upload Page    ${album}
    Select Photo File    sample.jpg
    Upload Queued Photos    1
    Switch User    test
    Open Album    ${album}
    Wait Until Element Is Visible    css:.pg-tile
    Wait Until Keyword Succeeds    10s    200ms    Gallery Images Are Decoded
    Click Button    Manage album access
    Wait Until Element Is Visible    css:[aria-label="Revoke access for contributor"]
    Click Button    css:[aria-label="Revoke access for contributor"]
    Wait Until Page Contains    No contributors yet.
    Switch User    contributor
    Page Should Not Contain Element    css:[aria-label="Open ${album}"]
    Library Should Contain Photos    1

*** Keywords ***
Switch User
    [Arguments]    ${username}
    Click Button    Log out
    Wait Until Element Is Visible    id:login-username
    Go To    ${ALBUMS_URL}/#/
    Sign In    ${username}
