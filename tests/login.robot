*** Settings ***
Documentation     testplan 8 (login success) and 9 (login failure)
Resource          account.resource
Suite Setup       Open Logged Out
Suite Teardown    Close All Browsers
Test Setup        Go To Login Page
Test Teardown     Run Keyword If Test Failed    Capture Page Screenshot

*** Test Cases ***
User Successfully Logs In
    [Tags]    TC8
    Log In With    ${USERNAME}    ${PASSWORD}
    Wait Until Page Contains    Photo albums
    Location Should Contain    \#/
    Page Should Contain Button    css:.am-header button.am-btn--primary
    Page Should Contain Link    Photos
    Page Should Contain Link    Upload
    [Teardown]    Log Out If Logged In

Login Edge Case Submit With The Enter Key
    [Tags]    TC8    edge-case
    Input Text    id:login-username    ${USERNAME}
    Input Password    id:login-password    ${PASSWORD}
    Press Keys    id:login-password    ENTER
    Wait Until Page Contains    Photo albums
    [Teardown]    Log Out If Logged In

Login Edge Case Spaces Around The Username
    [Tags]    TC8    edge-case    known-bug
    Log In With    ${SPACE}${USERNAME}${SPACE}    ${PASSWORD}
    Wait Until Page Contains    Photo albums
    [Teardown]    Log Out If Logged In

User Unsuccessfully Logs In
    [Tags]    TC9
    [Template]    Login Should Fail
    # username      password          expect the message?
    ${USERNAME}     wrong-pass-123    ${TRUE}
    qa-no-such-user    ${PASSWORD}    ${TRUE}
    ${EMPTY}        ${PASSWORD}       ${FALSE}
    ${USERNAME}     ${EMPTY}          ${FALSE}
    ${EMPTY}        ${EMPTY}          ${FALSE}

*** Keywords ***
Login Should Fail
    [Arguments]    ${user}    ${password}    ${check_message}
    Log In With    ${user}    ${password}
    IF    ${check_message}
        Wait Until Page Contains    ${LOGIN_ERROR_TEXT}
    END
    Sleep    1s
    Page Should Not Contain    Photo albums
    Page Should Contain Element    id:login-username
